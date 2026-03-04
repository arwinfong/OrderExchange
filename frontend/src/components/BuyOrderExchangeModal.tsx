import React, { useState } from 'react';
import type { OrderProps } from '../types/Order';
import { getTokenSymbolByAddress, getTokenBySymbol } from '../types/ERC20Tokens';
import { ContractAbi } from '../types/ContractAbi';
import { BaseError, ContractFunctionRevertedError, erc20Abi, getAddress, parseUnits, verifyTypedData } from 'viem';
import { sepolia } from 'viem/chains';
import { getTokenBalance } from '../types/ERC20';

interface OrderExchangeModalProps {
    isOpen: boolean;
    onClose: () => void;
    onSubmit: (order: OrderFormData) => void;
    order: OrderProps | null;
    publicClient: any;
    walletClient: any;
    account: any;
    address: any;
    tx: any;
}

export interface OrderFormData {
    tokenA: string;
    tokenB: string;
    amountA: string;
    amountB: string;
}

export const BuyOrderExchangeModal: React.FC<OrderExchangeModalProps> = ({
    isOpen,
    onClose,
    onSubmit,
    order,
    publicClient,
    walletClient,
    account,
    address,
    tx
}) => {
    const [error, setError] = useState<string | null>(null);

    const [formData, setFormData] = useState<OrderFormData>({
        tokenA: order ? order.tokenA : '',
        tokenB: order ? order.tokenB : '',
        amountA: '',
        amountB: '',
    });

    const handleChange = (e: React.ChangeEvent<HTMLInputElement>) => {
        const { name, value } = e.target;
        setFormData((prev) => ({ ...prev, [name]: value }));
    };

    const ensureContract = async (targetAddress: string, label: string) => {
        const checksumAddress = getAddress(targetAddress);
        const bytecode = await publicClient.getBytecode({ address: checksumAddress });
        if (!bytecode || bytecode === '0x') {
            throw new Error(`${label} is not a contract on connected chain: ${checksumAddress}`);
        }
    };

    const readErc20 = async (
        tokenAddress: string,
        functionName: 'balanceOf' | 'allowance' | 'decimals',
        args: readonly unknown[],
        label: string
    ) => {
        const checksumAddress = getAddress(tokenAddress);
        try {
            return await publicClient.readContract({
                address: checksumAddress,
                abi: erc20Abi,
                functionName,
                args,
            });
        } catch (error) {
            if (error instanceof BaseError) {
                const message = error.shortMessage || error.message;
                if (message.includes('returned no data')) {
                    throw new Error(`${label} is not ERC20-compatible for ${functionName}: ${checksumAddress}`);
                }
            }
            throw error;
        }
    };

    function getTokenSymbol(address: string): string {
        return getTokenSymbolByAddress(address) || address;
    }

    const estimateGasForContract = async (params: any) => {
        const { account: accountParam, address, abi, functionName, args = [], value } = params;
        try {
            return await publicClient.estimateContractGas({
                account: getAddress(accountParam?.address ?? accountParam),
                address: getAddress(address),
                abi,
                functionName,
                args,
                value,
            });
        } catch (error) {
            console.error(`Error estimating gas for ${functionName}:`, error);
            throw error;
        }
    }

    const approveToken = async (tokenAddress: string, amount: string, order: OrderProps | null) => {
        if (!order) {
            throw new Error("Order is null");
        }
        try {
            const owner = getAddress(account?.address ?? account);
            const spender = getAddress(order.id);
            const token = getAddress(tokenAddress);

            const hash = await walletClient.writeContract({
                account: owner,
                chain: sepolia,
                address: token,
                abi: erc20Abi,
                functionName: 'approve',
                args: [spender, BigInt(amount)],
            });
            // wait for next block so that approval goes through
            await publicClient.waitForTransactionReceipt({ hash });
        } catch (error) {
            console.error('Error approving token:', error);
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

    const handleSubmit = async (e: React.FormEvent) => {
        e.preventDefault();
        if (!order?.id) throw new Error('Order is null');

        try {
            const orderAddress = getAddress(order.id);
            const connected = getAddress(account?.address ?? account);

            const walletAddr = getAddress(walletClient?.account?.address ?? connected);
            if (walletAddr !== connected) {
                setError('Connected wallet does not match expected buyer address');
            }
  
            await ensureContract(orderAddress, 'Order address');
            
            const [seller, tokenA, tokenB, expirationTime, nonce, chainId] = await Promise.all([
                publicClient.readContract({ address: orderAddress, abi: ContractAbi.orderRead, functionName: 'seller' }),
                publicClient.readContract({ address: orderAddress, abi: ContractAbi.orderRead, functionName: 'tokenA' }),
                publicClient.readContract({ address: orderAddress, abi: ContractAbi.orderRead, functionName: 'tokenB' }),
                publicClient.readContract({ address: orderAddress, abi: ContractAbi.orderRead, functionName: 'expirationTime' }),
                publicClient.readContract({ address: orderAddress, abi: ContractAbi.orderRead, functionName: 'nonce' }),
                publicClient.getChainId(),
            ]);

            await Promise.all([
                ensureContract(getAddress(tokenA), 'tokenA'),
                ensureContract(getAddress(tokenB), 'tokenB'),
            ]);

            const tokenADecimals = await readErc20(getAddress(tokenA), 'decimals', [], 'tokenA');
            const tokenBDecimals = await readErc20(getAddress(tokenB), 'decimals', [], 'tokenB');

            const amountA = parseUnits(formData.amountA || '0', Number(tokenADecimals));
            const amountB = parseUnits(formData.amountB || '0', Number(tokenBDecimals));

            
            const userBalance = await getTokenBalance(getAddress(tokenB), seller);
            console.log('User balance of tokenB:', userBalance.toString());
            console.log('AmountB to sell:', amountB.toString());
            if (userBalance < amountB) {
                setError('Insufficient balance of tokenB');
                return;
            }
            
            await approveToken(getAddress(tokenB), amountB.toString(), order);

            const signature = await walletClient.signTypedData({
                account: connected, // use exact sender address
                domain: {
                    name: 'Order',
                    version: '1',
                    chainId: Number(chainId),
                    verifyingContract: orderAddress,
                },
                types: {
                    Fill: [
                        { name: 'buyer', type: 'address' },
                        { name: 'tokenA', type: 'address' },
                        { name: 'tokenB', type: 'address' },
                        { name: 'amountA', type: 'uint256' },
                        { name: 'amountB', type: 'uint256' },
                        { name: 'expirationTime', type: 'uint256' },
                        { name: 'nonce', type: 'uint256' },
                    ],
                },
                primaryType: 'Fill',
                message: {
                    buyer: connected,
                    tokenA: getAddress(tokenA),
                    tokenB: getAddress(tokenB),
                    amountA,
                    amountB,
                    expirationTime: BigInt(expirationTime),
                    nonce: BigInt(nonce),
                },
            });

            const gas = await estimateGasForContract({
                account: connected,
                address: orderAddress,
                chain: sepolia,
                abi: ContractAbi.placeOrder,
                functionName: 'placeOrder',
                args: [getAddress(tokenA), getAddress(tokenB), amountA, amountB, signature],
            });

            const txHash = await walletClient.writeContract({
                account: connected,
                address: orderAddress,
                chain: sepolia,
                abi: ContractAbi.placeOrder,
                functionName: 'placeOrder',
                args: [getAddress(tokenA), getAddress(tokenB), amountA, amountB, signature],
                gas,
            })

            console.log('Order filled:', txHash);
            setFormData({ tokenA: '', tokenB: '', amountA: '', amountB: '' });
            onClose();
        } catch (error) {
            console.error('Error filling order:', error);
            if (error instanceof ContractFunctionRevertedError) {
                const decoded = publicClient.decodeErrorResult({
                    abi: ContractAbi.placeOrder,
                    data: error.data,
                });
                console.error('Decoded revert reason:', decoded);
                alert(`Failed to fill order: ${decoded?.[0] || error.message}`);
            } else {
                alert(`Failed to fill order: ${error instanceof Error ? error.message : String(error)}`);
            }
        }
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
                    <div>
                        <h3 className="mb-3 text-m font-medium text-slate-300">{getTokenSymbol(order?.tokenA || '') || 'Token A'}</h3>
                        <div>
                            <label className="mb-1 block text-sm font-medium text-slate-300">Buy</label>
                            <input
                                type="number"
                                name="amountA"
                                value={formData.amountA}
                                max={Number(order?.tokenAAmount)}
                                onChange={handleChange}
                                placeholder="Enter amount"
                                min="0"
                                step="any"
                                className="w-full rounded-lg border border-slate-700 bg-slate-800 px-3 py-2 text-slate-100 placeholder-slate-500 outline-none transition focus:border-blue-500 focus:ring-2 focus:ring-blue-500/30"
                                required
                            />
                        </div>
                    </div>

                    <div>
                        <h3 className="mb-3 text-m font-medium text-slate-300">{getTokenSymbol(order?.tokenB || '') || 'Token B'}</h3>
                        <div>
                            <label className="mb-1 block text-sm font-medium text-slate-300">Sell</label>
                            <input
                                type="number"
                                name="amountB"
                                value={formData.amountB}
                                onChange={handleChange}
                                placeholder="Enter amount"
                                max={Number(order?.tokenBAmount)}
                                min="0"
                                step="any"
                                className="w-full rounded-lg border border-slate-700 bg-slate-800 px-3 py-2 text-slate-100 placeholder-slate-500 outline-none transition focus:border-blue-500 focus:ring-2 focus:ring-blue-500/30"
                                required
                            />
                        </div>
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
