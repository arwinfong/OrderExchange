import {
  createPublicClient,
  createWalletClient,
  custom,
  getAddress,
  isAddress,
  formatUnits,
  parseUnits,
  parseAbi,
} from 'viem'
import { sepolia } from 'viem/chains'

const erc20Abi = parseAbi([
  'function name() view returns (string)',
  'function symbol() view returns (string)',
  'function decimals() view returns (uint8)',
  'function totalSupply() view returns (uint256)',
  'function balanceOf(address) view returns (uint256)',
  'function allowance(address owner, address spender) view returns (uint256)',
  'function approve(address spender, uint256 amount) returns (bool)',
])

export const publicClient = createPublicClient({
  chain: sepolia,
  transport: custom(window.ethereum!), // browser wallet
})

export const walletClient = createWalletClient({
  chain: sepolia,
  transport: custom(window.ethereum!),
})

export async function loadToken(tokenAddressInput: string) {
  if (!isAddress(tokenAddressInput)) throw new Error('Invalid token address')
  const token = getAddress(tokenAddressInput)

  const code = await publicClient.getBytecode({ address: token })
  if (!code || code === '0x') throw new Error('Address is not a contract')

  const [name, symbol, decimals] = await Promise.all([
    publicClient.readContract({ address: token, abi: erc20Abi, functionName: 'name' }),
    publicClient.readContract({ address: token, abi: erc20Abi, functionName: 'symbol' }),
    publicClient.readContract({ address: token, abi: erc20Abi, functionName: 'decimals' }),
  ])

  return { address: token, name, symbol, decimals }
}

export async function getTokenBalance(token: `0x${string}`, user: `0x${string}`, decimals: number) {
  const raw = await publicClient.readContract({
    address: token,
    abi: erc20Abi,
    functionName: 'balanceOf',
    args: [user],
  })
  return formatUnits(raw, decimals)
}

export async function ensureApproval(
  token: `0x${string}`,
  owner: `0x${string}`,
  spender: `0x${string}`,
  humanAmount: string,
  decimals: number
) {
  const needed = parseUnits(humanAmount, decimals)
  const current = await publicClient.readContract({
    address: token,
    abi: erc20Abi,
    functionName: 'allowance',
    args: [owner, spender],
  })

  if (current >= needed) return null

  const hash = await walletClient.writeContract({
    address: token,
    abi: erc20Abi,
    functionName: 'approve',
    args: [spender, needed],
    account: owner,
  })

  return hash
}