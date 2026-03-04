import React, { useEffect, useState } from 'react';
import type { OrderProps } from '../types/Order';
import { ContractAbi } from '../types/ContractAbi';
import { getTokenAddress, getTokenBySymbol, getTokenSymbols } from '../types/ERC20Tokens';
import { sepolia } from 'viem/chains';
import { erc20Abi, formatUnits, getAddress, parseUnits, keccak256 } from 'viem';

interface OrderExchangeModalProps {
    isOpen: boolean;
    onClose: () => void;
    onSubmit: (order: OrderFormData) => void;
    publicClient: any;
    walletClient: any;
    account: any;
    address: any;
    deploymentBlock: number;
}

export interface OrderFormData {
    tokenA: string;
    tokenB: string;
    amountA: string;
    amountB: string;
    days: string;
    hours: string;
}

const FormGroup: React.FC<{ label: string; children: React.ReactNode }> = ({ label, children }) => (
    <div>
        <label className="mb-2 block text-sm font-medium text-slate-300">{label}</label>
        {children}
    </div>
);

export const SellOrderExchangeModal: React.FC<OrderExchangeModalProps> = ({
    isOpen,
    onClose,
    onSubmit,
    publicClient,
    walletClient,
    account,
    address,
    deploymentBlock
}) => {
    const [chainId, setChainId] = useState<number | null>(null);
    const [tokenABalance, setTokenABalance] = useState<string | null>(null);
    const [tokenBBalance, setTokenBBalance] = useState<string | null>(null);
    const [error, setError] = useState<string | null>(null);

    useEffect(() => {
        if (!error) return;

        const timeoutId = window.setTimeout(() => {
            setError(null);
        }, 2500);

        return () => window.clearTimeout(timeoutId);
    }, [error]);

    useEffect(() => {
        const loadChainId = async () => {
            if (!publicClient || !isOpen) return;
            try {
                const currentChainId = await publicClient.getChainId();
                setChainId(currentChainId);
            } catch (error) {
                console.error('Error loading chain id:', error);
            }
        };

        void loadChainId();
    }, [publicClient, isOpen]);

    const [formData, setFormData] = useState<OrderFormData>({
        tokenA: '',
        tokenB: '',
        amountA: '',
        amountB: '',
        days: '',
        hours: '',
    });

    const handleChange = (e: React.ChangeEvent<HTMLInputElement>) => {
        const { name, value } = e.target;
        setFormData((prev) => ({ ...prev, [name]: value }));
    };

    const handleTokenAChange = async (e: React.ChangeEvent<HTMLSelectElement>) => {
        const selectedToken = e.target.value;
        setFormData((prev) => ({ ...prev, tokenA: selectedToken }));

        if (!selectedToken || !publicClient || !account) {
            setTokenABalance(null);
            return;
        }

        try {
            const activeChainId = chainId ?? (await publicClient.getChainId());
            const tokenAddress = getTokenAddress(selectedToken, activeChainId);
            const owner = getAddress((account?.address ?? account) as `0x${string}`);

            if (!tokenAddress) {
                setTokenABalance(null);
                return;
            }

            const balance = await getTokenBalance(tokenAddress, owner);
            const tokenDecimals = getTokenBySymbol(selectedToken)?.decimals ?? 18;
            setTokenABalance(formatUnits(balance, tokenDecimals));
        } catch (error) {
            console.error('Error loading tokenA balance:', error);
            setTokenABalance(null);
        }
    };

    const handleTokenBChange = async (e: React.ChangeEvent<HTMLSelectElement>) => {
        const selectedToken = e.target.value;
        setFormData((prev) => ({ ...prev, tokenB: selectedToken }));
        if (!selectedToken || !publicClient || !account) {
            setTokenBBalance(null);
            return;
        }
        try {
            const activeChainId = chainId ?? (await publicClient.getChainId());
            const tokenAddress = getTokenAddress(selectedToken, activeChainId);
            const owner = getAddress((account?.address ?? account) as `0x${string}`);

            if (!tokenAddress) {
                setTokenBBalance(null);
                return;
            }

            const balance = await getTokenBalance(tokenAddress, owner);
            const tokenDecimals = getTokenBySymbol(selectedToken)?.decimals ?? 18;
            setTokenBBalance(formatUnits(balance, tokenDecimals));
        } catch (error) {
            console.error('Error loading tokenB balance:', error);
            setTokenBBalance(null);
        }
    };

    const estimateGasForContract = async (params: any) => {
        const { address, abi, functionName, args = [], value } = params;
        try {
            const gasEstimate = await publicClient.estimateContractGas({
                account,
                address,
                abi,
                functionName,
                args,
                value
            });
            return gasEstimate;
        } catch (error) {
            console.error('Error estimating gas:', error);
            throw error;
        }
    }

    const getTokenBalance = async (tokenAddress: string, owner: string): Promise<bigint> => {
        try {
            const balance = await publicClient.readContract({
                address: getAddress(tokenAddress),
                abi: erc20Abi,
                functionName: 'balanceOf',
                args: [getAddress(owner)]
            });

            return balance;
        } catch (error) {
            console.error('Error fetching token balance:', error);
            throw error;
        }
    }

    const approveToken = async (tokenAddress: string, amount: string, spender: any) => {

        try {
            const owner = getAddress((account?.address ?? account) as `0x${string}`);
            const token = getAddress(tokenAddress);
            const spenderAddr = getAddress(spender);

            const gas = await estimateGasForContract({
                address: token,
                account: owner,
                chain: sepolia,
                abi: erc20Abi,
                functionName: 'approve',
                args: [spenderAddr, BigInt(amount)],
            });

            const txHash = await walletClient.writeContract({
                account: owner,
                address: token,
                chain: sepolia,
                abi: erc20Abi,
                functionName: 'approve',
                args: [spenderAddr, BigInt(amount)],
                gas,
            });

            console.log('Approval transaction hash:', txHash);
        } catch (error) {
            console.error('Error approving token:', error);
            throw error;
        }
    }

    const getCreatedOrderAddressFromTx = async (txHash: `0x${string}`) => {
        const receipt = await publicClient.waitForTransactionReceipt({ hash: txHash })

        const logs = await publicClient.getLogs({
            address: getAddress(address),
            event: ContractAbi.event,
            fromBlock: receipt.blockNumber,
            toBlock: receipt.blockNumber,
        })

        const log = logs.find((l: any) => l.transactionHash?.toLowerCase() === txHash.toLowerCase())
        const orderAddr = log?.args?.order
        if (!orderAddr) throw new Error('Order address not found in tx logs')
        return getAddress(orderAddr as `0x${string}`)
    }

    const handleSubmit = async (e: React.FormEvent) => {
        e.preventDefault();

        console.log(address)
        const chainId = await publicClient.getChainId();

        const tokenA = getTokenBySymbol(formData.tokenA);
        const tokenB = getTokenBySymbol(formData.tokenB);
  
        const rawTokenAAddress = getTokenAddress(formData.tokenA, chainId);
        const rawTokenBAddress = getTokenAddress(formData.tokenB, chainId)

        const tokenAAddress = getAddress(rawTokenAAddress?.toLowerCase() as `0x${string}`);
        const tokenBAddress = getAddress(rawTokenBAddress?.toLowerCase() as `0x${string}`);

        const duration = (parseInt(formData.days) || 0) * 86400 + (parseInt(formData.hours) || 0) * 3600;
        const amountAWei = parseUnits(formData.amountA || '0', tokenA?.decimals ?? 18);
        const amountBWei = parseUnits(formData.amountB || '0', tokenB?.decimals ?? 18);

        const seller = account?.address ?? account; // supports both shapes

        if (!seller) {
            setError('Wallet not connected');
            return;
        }
        if (!tokenAAddress) {
            setError(`tokenA address is unavailable for chainId ${chainId}`);
            return;
        }
        if (!tokenBAddress){
            setError(`tokenB address is unavailable for chainId ${chainId}`);
            return;
        }
        if (getAddress(tokenAAddress) === getAddress(tokenBAddress)) {
            setError('Token A and Token B cannot be the same');
            return;
        }
        
        // check if user has enough balance of tokenA
        const userBalance = await getTokenBalance(tokenAAddress, seller);
        if (userBalance < amountAWei) {
            setError('Insufficient balance of tokenA');
            return;
        }

        const nonce = 0n;
        const witness = '0x' as const;
        const witnessHash = keccak256(witness);

        const orderData = {
            seller,
            label: 'My Order',
            tokenA: tokenAAddress,
            tokenB: tokenBAddress,
            amountA: amountAWei,
            amountB: amountBWei,
            orderDuration: BigInt(duration),
            nonce,
            witness,
        } as const;

        const signature = await walletClient.signTypedData({
            account,
            domain: {
                name: 'Exchange',
                version: '1',
                chainId,
                verifyingContract: getAddress(address),
            },
            types: {
                CreateOrder: [
                    { name: 'seller', type: 'address' },
                    { name: 'label', type: 'string' },
                    { name: 'tokenA', type: 'address' },
                    { name: 'tokenB', type: 'address' },
                    { name: 'amountA', type: 'uint256' },
                    { name: 'amountB', type: 'uint256' },
                    { name: 'orderDuration', type: 'uint256' },
                    { name: 'nonce', type: 'uint256' },
                    { name: 'witnessHash', type: 'bytes32' },
                ],
            },
            primaryType: 'CreateOrder',
            message: {
                seller,
                label: 'My Order',
                tokenA: tokenAAddress,
                tokenB: tokenBAddress,
                amountA: amountAWei,
                amountB: amountBWei,
                orderDuration: BigInt(duration),
                nonce,
                witnessHash,
            },
        });

        const gas = await estimateGasForContract({
            address,
            abi: ContractAbi.createOrder,
            functionName: 'createOrder',
            args: [orderData, signature],
        });

        const hash = await walletClient.writeContract({
            account,
            chain: sepolia,
            address,
            abi: ContractAbi.createOrder,
            functionName: 'createOrder',
            args: [orderData, signature],
            gas,
        });

        const orderHash = await getCreatedOrderAddressFromTx(hash);

        const approveTokenResult = await approveToken(tokenAAddress, amountAWei.toString(), orderHash);
        // wait for next block so that approval goes through
        await publicClient.waitForTransactionReceipt({ hash: approveTokenResult });
        onSubmit(formData);
        setFormData({ tokenA: '', tokenB: '', amountA: '', amountB: '', days: '', hours: '' });
        onClose();
    };

    if (!isOpen) return null;

    return (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/70 backdrop-blur-sm">
            <div className="w-full max-w-md rounded-2xl border border-slate-700 bg-slate-900 p-6 shadow-2xl">
                <div className="mb-5 flex items-center justify-between">
                    <h2 className="text-xl font-semibold text-slate-100">Place Order</h2>
                    <button
                        onClick={onClose}
                        className="flex h-8 w-8 items-center justify-center rounded-md bg-slate-800 text-slate-400 transition hover:bg-slate-700 hover:text-slate-200"
                        aria-label="Close modal"
                    >
                        x
                    </button>
                </div>

                <form onSubmit={handleSubmit} className="space-y-4">
                    <FormGroup label="Token to Sell">
                        <select
                            name="tokenA"
                            value={formData.tokenA}
                            onChange={handleTokenAChange}
                            className="w-full rounded-lg border border-slate-700 bg-slate-800 px-3 py-2 text-slate-100 outline-none transition focus:border-blue-500 focus:ring-2 focus:ring-blue-500/30"
                            required
                        >
                            <option value="">Select Token to sell</option>
                            {getTokenSymbols().map((symbol) => (
                                <option
                                    key={`sell-${symbol}`}
                                    value={symbol}
                                    disabled={chainId !== null && !getTokenAddress(symbol, chainId)}
                                >
                                    {chainId !== null && !getTokenAddress(symbol, chainId)
                                        ? `${symbol} (unsupported on this network)`
                                        : symbol}
                                </option>
                            ))}
                        </select>
                    </FormGroup>

                    <FormGroup label={`Token amount to sell ${tokenABalance !== null ? `(Your balance: ${tokenABalance})` : ''}`}>
                        <input
                            type="number"
                            name="amountA"
                            value={formData.amountA}
                            onChange={handleChange}
                            placeholder="Enter amount"
                            min="0"
                            step="any"
                            className="w-full rounded-lg border border-slate-700 bg-slate-800 px-3 py-2 text-slate-100 placeholder-slate-500 outline-none transition focus:border-blue-500 focus:ring-2 focus:ring-blue-500/30"
                            required
                        />
                    </FormGroup>

                    <FormGroup label="Token to buy">
                        <select
                            name="tokenB"
                            value={formData.tokenB}
                            onChange={handleTokenBChange}
                            className="w-full rounded-lg border border-slate-700 bg-slate-800 px-3 py-2 text-slate-100 outline-none transition focus:border-blue-500 focus:ring-2 focus:ring-blue-500/30"
                            required
                        >
                            <option value="">Select Token to buy</option>
                            {getTokenSymbols().map((symbol) => (
                                <option
                                    key={`buy-${symbol}`}
                                    value={symbol}
                                    disabled={chainId !== null && !getTokenAddress(symbol, chainId)}
                                >
                                    {chainId !== null && !getTokenAddress(symbol, chainId)
                                        ? `${symbol} (unsupported on this network)`
                                        : symbol}
                                </option>
                            ))}
                        </select>
                    </FormGroup>

                    <FormGroup label={`Buy Amount ${tokenBBalance !== null ? `(Your balance: ${tokenBBalance})` : ''}`}>
                        <input
                            type="number"
                            name="amountB"
                            value={formData.amountB}
                            onChange={handleChange}
                            placeholder="Enter amount"
                            min="0"
                            step="any"
                            className="w-full rounded-lg border border-slate-700 bg-slate-800 px-3 py-2 text-slate-100 placeholder-slate-500 outline-none transition focus:border-blue-500 focus:ring-2 focus:ring-blue-500/30"
                            required
                        />
                    </FormGroup>

                    <div className="space-y-3">
                        <FormGroup label="Order Duration">
                            <div className="flex gap-2">
                                <div className="flex-1">
                                    <label className="mb-1 block text-xs text-slate-400">Days</label>
                                    <input
                                        type="number"
                                        name="days"
                                        value={formData.days}
                                        min="0"
                                        placeholder="0"
                                        onChange={handleChange}
                                        className="w-full rounded-lg border border-slate-700 bg-slate-800 px-3 py-2 text-slate-100 outline-none transition focus:border-blue-500 focus:ring-2 focus:ring-blue-500/30"
                                    />
                                </div>
                                <div className="flex-1">
                                    <label className="mb-1 block text-xs text-slate-400">Hours</label>
                                    <input
                                        type="number"
                                        name="hours"
                                        min="0"
                                        value={formData.hours}
                                        max="23"
                                        placeholder="0"
                                        onChange={handleChange}
                                        className="w-full rounded-lg border border-slate-700 bg-slate-800 px-3 py-2 text-slate-100 outline-none transition focus:border-blue-500 focus:ring-2 focus:ring-blue-500/30"
                                    />
                                </div>
                            </div>
                        </FormGroup>
                    </div>

                    {error && <div className="w-full rounded-lg bg-red-900/30 border border-red-700 px-3 py-2 text-red-200 text-sm">{error}</div>}
                    <div className="flex gap-3 pt-2">
                        <button
                            type="button"
                            onClick={onClose}
                            className="flex-1 rounded-lg border border-slate-700 px-4 py-2 text-slate-200 transition hover:bg-slate-800"
                        >
                            Cancel
                        </button>
                        <button
                            type="submit"
                            className="flex-1 rounded-lg bg-blue-600 px-4 py-2 font-medium text-white transition hover:bg-blue-500"
                        >
                            Submit Order
                        </button>
                    </div>
                </form>
            </div>
        </div>
    );
};
