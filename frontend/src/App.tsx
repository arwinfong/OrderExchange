import { useState, useEffect, useRef } from 'react'
import type { OrderProps, OrderStatus } from './types/Order';
import './App.css'
import { BuyOrderExchangeModal, type OrderFormData } from './components/BuyOrderExchangeModal';
import OrderExchangeTable from './components/OrderExchangeTable';
import { createWalletClient, createPublicClient, custom, getAddress } from 'viem';
import { SellOrderExchangeModal } from './components/SellOrderExchangeModal';
import { ContractAbi } from './types/ContractAbi';

type AppConfig = Record<string, { address: string; hash: string }>

function App() {

  const [account, setAccount] = useState<string | null>(null)
  const [address, setAddress] = useState<string | null>(null)
  const [deploymentBlock, setDeploymentBlock] = useState<number>(0)
  const [tx, setTx] = useState<string | null>(null)
  const [walletClient, setWalletClient] = useState<any>(null)
  const [publicClient, setPublicClient] = useState<any>(null)
  const [isConnecting, setIsConnecting] = useState(false)
  const [isAccountMenuOpen, setIsAccountMenuOpen] = useState(false)
  const [isBuyOrderModalOpen, setIsBuyOrderModalOpen] = useState(false)
  const [isSellOrderModalOpen, setIsSellOrderModalOpen] = useState(false)
  const [selectedOrder, setSelectedOrder] = useState<OrderProps | null>(null)
  const [orders, setOrders] = useState<OrderProps[]>([])
  const [isBootstrapping, setIsBootstrapping] = useState(true)

  const configCacheRef = useRef<AppConfig | null>(null)
  const currentChainIdRef = useRef<number | null>(null)
  const contractAddress = '0xf034A7C011F6EB8f1b3DA3B5F136E3836314e564';

  const loadConfig = async (): Promise<AppConfig> => {
    const configUrl = new URL('config.json', window.location.origin + import.meta.env.BASE_URL).toString()
    const response = await fetch(configUrl)
    if (!response.ok) {
      throw new Error(`Failed to load config: ${response.statusText}`)
    }
    return await response.json()
  }

  useEffect(() => {
    const bootstrap = async () => {
      try {
        if (!window.ethereum) return
        if (localStorage.getItem('walletDisconnected') === 'true') return

        const { walletClient: wc, publicClient: pc } = await ensureClients()

        const accounts = (await window.ethereum.request({ method: 'eth_accounts' })) as string[]
        const connected = accounts?.[0]
        if (!connected) return

        setAccount(connected)

        const chainId = await wc.getChainId()
        currentChainIdRef.current = chainId

        if (!configCacheRef.current) {
          configCacheRef.current = await loadConfig()
        }

        const chainConfig = configCacheRef.current?.[String(chainId)]
        if (!chainConfig?.address) return

        setAddress(chainConfig.address)
        setDeploymentBlock(await resolveDeploymentBlock(pc, chainConfig))

        await refreshOrders({ connectedAccount: connected, chainId, client: pc })
      } catch (e) {
        console.error('Bootstrap failed:', e)
      } finally {
        setIsBootstrapping(false)
      }
    }

    void bootstrap()
  }, [])

  const disconnectWallet = () => {
    setAccount(null)
    setAddress(null)
    setTx(null)
    setWalletClient(null)
    setPublicClient(null)
    setOrders([])
    setIsAccountMenuOpen(false)
    currentChainIdRef.current = null
    configCacheRef.current = null

    localStorage.setItem('walletDisconnected', 'true')
  }

  const getStatus = async (orderId: string, client: any): Promise<OrderStatus> => {
    try {
      const cancelled = await client.readContract({
        address: orderId,
        abi: ContractAbi.orderRead,
        functionName: 'cancelled',
        args: [],
      })
      return cancelled ? 'cancelled' : 'active'
    } catch (error) {
      console.error('Error getting order status:', error)
      return 'cancelled'
    }
  }

  const hydrateOrderState = async (orders: Promise<OrderProps>[]): Promise<OrderProps[]> => {
    return await Promise.all(orders)
  }

  const refreshOrders = async (opts?: { connectedAccount?: string; chainId?: number; client?: any }) => {
    const activeAccount = opts?.connectedAccount ?? account
    const activeChainId = opts?.chainId ?? currentChainIdRef.current
    const client = opts?.client ?? publicClient

    if (!activeAccount || !activeChainId || !client || !configCacheRef.current) return

    const chainConfig = configCacheRef.current[String(activeChainId)]
    if (!chainConfig?.address) return

    const startBlock = await resolveDeploymentBlock(client, chainConfig)
    const logs = await fetchEvents(client, chainConfig.address, startBlock)
    const logsWithTimestamps = await addTimestampsToLogs(client, logs)
    const sortedLogs = logsWithTimestamps.sort((a, b) => b.timestamp - a.timestamp)

    const rows = sortedLogs.map(async (log) => ({
      tx: log.transactionHash as string,
      id: log.args.order as string,
      tokenA: log.args.tokenA as string,
      tokenB: log.args.tokenB as string,
      seller: log.args.seller as string,
      tokenAAmount: log.args.amountA as string | number,
      tokenBAmount: log.args.amountB as string | number,
      expirationDate: log.expirationTime as string,
      status: await getStatus(log.args.order as string, client),
    }))

    const hydratedOrders = await hydrateOrderState(rows)
    setOrders(hydratedOrders)
  }

  useEffect(() => {
    const bootstrap = async () => {
      try {
        if (!window.ethereum) return
        if (localStorage.getItem('walletDisconnected') === 'true') return

        const { walletClient: wc, publicClient: pc } = await ensureClients()

        const accounts = (await window.ethereum.request({ method: 'eth_accounts' })) as string[]
        const connected = accounts?.[0]
        if (!connected) return

        setAccount(connected)

        const chainId = await wc.getChainId()
        currentChainIdRef.current = chainId

        if (!configCacheRef.current) {
          configCacheRef.current = await loadConfig()
        }

        const chainConfig = configCacheRef.current?.[String(chainId)]
        if (!chainConfig?.address) return

        setAddress(chainConfig.address)
        setDeploymentBlock(await resolveDeploymentBlock(pc, chainConfig))

        await refreshOrders({ connectedAccount: connected, chainId, client: pc })
      } catch (e) {
        console.error('Bootstrap failed:', e)
      } finally {
        setIsBootstrapping(false)
      }
    }

    void bootstrap()
  }, [])

  const ensureClients = async () => {
    if (!window.ethereum) {
      throw new Error('MetaMask is not installed')
    }

    let nextWalletClient = walletClient
    if (!nextWalletClient) {
      nextWalletClient = createWalletClient({
        transport: custom(window.ethereum),
      })
      setWalletClient(nextWalletClient)
    }

    let nextPublicClient = publicClient
    if (!nextPublicClient) {
      nextPublicClient = createPublicClient({
        transport: custom(window.ethereum),
      })
      setPublicClient(nextPublicClient)
    }

    return { walletClient: nextWalletClient, publicClient: nextPublicClient }
  }

  const fetchEvents = async (client: any, contractAddress: string, fromBlock: number) => {
    return await client.getLogs({
      address: getAddress(contractAddress),
      event: ContractAbi.event,
      fromBlock: BigInt(fromBlock),
      toBlock: "latest",
    })
  }

  async function addTimestampsToLogs(client: any, logs: any[]) {
    const uniqueBlocks = Array.from(
      new Set(logs.map((log) => log.blockNumber?.toString()).filter(Boolean))
    )
    const blocks = await Promise.all(
      uniqueBlocks.map((blockNumber) =>
        client.getBlock({ blockNumber: BigInt(blockNumber) })
      )
    )
    const timestampMap = new Map(
      blocks.map((block) => [block.number.toString(), Number(block.timestamp)])
    )

    return logs.map((log) => ({
      ...log,
      timestamp: timestampMap.get(log.blockNumber.toString()) ?? null,
      expirationTime:
        (timestampMap.get(log.blockNumber.toString()) ?? 0) + Number(log.args.orderDuration ?? 0),
    }))
  }

  const resolveDeploymentBlock = async (
    client: any,
    chainConfig: { address: string; hash: string; deploymentBlock?: number }
  ) => {
    if (chainConfig.hash) {
      const receipt = await client.getTransactionReceipt({
        hash: chainConfig.hash
      })
      return Number(receipt?.blockNumber) || 0
    }
    return Number(chainConfig.deploymentBlock ?? 0)
  }

  const connectWallet = async () => {
    setIsConnecting(true)
    try {
      const { walletClient: wc, publicClient: pc } = await ensureClients()

      const accounts = await wc.requestAddresses()
      const userAddress = accounts?.[0]
      if (!userAddress) throw new Error('No accounts found')

      setAccount(userAddress)
      localStorage.setItem('walletDisconnected', 'false')

      const chainId = await wc.getChainId()
      currentChainIdRef.current = chainId

      if (!configCacheRef.current || Object.keys(configCacheRef.current).length === 0) {
        configCacheRef.current = await loadConfig()
      }

      const chainConfig = configCacheRef.current[String(chainId)]
      if (!chainConfig?.address) {
        alert(`Unsupported network (chainId: ${chainId}). Please switch to a supported network.`)
        return
      }

      setAddress(chainConfig.address)
      setDeploymentBlock(await resolveDeploymentBlock(pc, chainConfig))
      await refreshOrders({ connectedAccount: userAddress, chainId, client: pc })
    } catch (error) {
      console.error('Error connecting wallet:', error)
    } finally {
      setIsConnecting(false)
      setIsBootstrapping(false)
    }
  }

  const handleOpenBuyOrderModal = async (order: OrderProps) => {
    setSelectedOrder(order)
    // get contract address
    setTx(order.tx)
    setAddress(order.id)
    setIsBuyOrderModalOpen(true)
  }

  const handleSubmitBuyOrder = () => {
    setIsBuyOrderModalOpen(false)
    setSelectedOrder(null)
  }

  const handleSubmitSellOrder = () => {
    setIsSellOrderModalOpen(false)
    setSelectedOrder(null)
  }

  if (isBootstrapping) {
    return (
      <div className="min-h-screen bg-gradient-to-br from-slate-900 to-slate-800 flex items-center justify-center p-4">
        <p className="text-slate-300">Loading wallet session...</p>
      </div>
    )
  }

  if (!account || localStorage.getItem('walletDisconnected') === 'true') {
    return (
      <div className="min-h-screen bg-gradient-to-br from-slate-900 to-slate-800 flex items-center justify-center p-4">
        <div className="w-full max-w-md bg-slate-800 rounded-lg shadow-xl p-8">
          <h1 className="text-3xl font-bold text-white mb-6 text-center">Order Token Exchange</h1>
          <p className="text-center text-slate-400 mb-6">Connect MetaMask to continue</p>
          <button
            onClick={connectWallet}
            disabled={isConnecting}
            className="w-full bg-blue-600 hover:bg-blue-700 disabled:bg-slate-600 text-white font-semibold py-3 rounded-lg transition"
          >
            {isConnecting ? 'Connecting...' : 'Connect MetaMask'}
          </button>
        </div>
      </div>
    )
  }

  return (
    <div className="min-h-screen w-full bg-gradient-to-br from-slate-900 to-slate-800 p-4 flex flex-col items-center">
        {/* Header */}
        <div className="flex items-center justify-between mb-8 w-full">
          <h1 className="text-3xl font-bold text-white">Order Token Exchange</h1>
          <div className="relative">
            <button 
              className="bg-slate-700 hover:bg-slate-600 text-white px-4 py-2 rounded-lg text-sm font-medium transition"
              onClick={() => setIsAccountMenuOpen(!isAccountMenuOpen)}
            >
              {account.slice(0, 6)}...{account.slice(-4)}
            </button>
            {isAccountMenuOpen && (
              <div className="absolute right-0 top-full mt-2 bg-slate-700 rounded-lg shadow-lg p-3 w-64 z-10">
            <p className="text-slate-300 text-sm mb-3">Network: <span className="text-blue-400">{window.ethereum?.networkVersion === '1' ? 'Mainnet' : window.ethereum?.networkVersion === '11155111' ? 'Sepolia' : `Chain ID: ${window.ethereum?.networkVersion}`}</span></p>
            {/* <p className="text-slate-300 text-sm mb-3">Balance: <span className="text-blue-400">{ethBalance} ETH</span></p> */}
          <button 
            onClick={disconnectWallet} 
            className="w-full bg-red-600 hover:bg-red-700 text-white px-3 py-2 rounded text-sm font-medium transition"
          >
            Disconnect
          </button>
              </div>
            )}
          </div>
        </div>
        <div>
          <div className="mb-6 w-full max-w-4xl">
            <a 
              href={`https://sepolia.etherscan.io/address/${contractAddress}`}
              target="_blank"
              rel="noopener noreferrer"
              className="text-blue-400 hover:text-blue-300 text-sm font-medium transition"
            >
              View Contract on Etherscan → ${contractAddress.slice(0, 6)}...{contractAddress.slice(-4)}
            </a>
          </div>
        </div>
      <div>
        <div className="flex gap-3 mb-6 w-full max-w-4xl">
          <button 
            onClick={() => refreshOrders()} 
            className="bg-slate-700 hover:bg-slate-600 text-white px-4 py-2 rounded-lg text-sm font-medium transition"
          >
            Refresh
          </button>
          <button 
            onClick={() => setIsSellOrderModalOpen(true)} 
            className="bg-green-600 hover:bg-green-700 text-white px-4 py-2 rounded-lg text-sm font-medium transition"
          >
            Create New Order
          </button>
        </div>
        <OrderExchangeTable
            orders={orders}
            onOrderClick={handleOpenBuyOrderModal}
            walletClient={walletClient}
            publicClient={publicClient}
            address={address}
            account={account}
        />
      </div>

      <BuyOrderExchangeModal
        isOpen={isBuyOrderModalOpen}
        onClose={() => {
          setIsBuyOrderModalOpen(false)
          setSelectedOrder(null)
        }}
        onSubmit={handleSubmitBuyOrder}
        order={selectedOrder}
        publicClient={publicClient}
        walletClient={walletClient}
        account={account}
        address={address}
        tx={tx}
      />

      <SellOrderExchangeModal
        isOpen={isSellOrderModalOpen}
        onClose={() => {
          setIsSellOrderModalOpen(false)
          setSelectedOrder(null)
        }}
        onSubmit={handleSubmitSellOrder}
        publicClient={publicClient}
        walletClient={walletClient}
        account={account}
        address={address}
        deploymentBlock={deploymentBlock}

       />
    </div>
  )
}

export default App