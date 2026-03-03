import type { OrderProps, OrderStatus } from "../types/Order"
import { getTokenBySymbol, getTokenSymbolByAddress, getTokenSymbols } from "../types/ERC20Tokens"
import { ContractAbi } from "../types/ContractAbi"
import { sepolia } from "viem/chains"

interface OrderExchangeTableProps {
    orders: OrderProps[]
    onOrderClick: (order: OrderProps) => void
    address: any
    account: any
    walletClient: any
    publicClient: any
    onSubmit?: (order: OrderProps) => void
    isRefreshing?: boolean
}

const statusClass: Record<OrderStatus, string> = {
    active: 'bg-green-500/20 text-green-300',
    cancelled: 'bg-red-500/20 text-red-300',
}

export default function OrderExchangeTable({
    orders,
    onOrderClick,
    address,
    account,
    walletClient,
    publicClient,
    isRefreshing = false
}: OrderExchangeTableProps) {
    function getTokenSymbol(address: string): string {
        return getTokenSymbolByAddress(address) || address;
    }

    function formatExpirationDate(expirationDate: string): string {
        const date = new Date(Number(expirationDate) * 1000);
        return date.toLocaleString();
    }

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

    const decimalizeAmount = (amount: string, token: string): string => {
        // get token decimal from ERC20Tokens.ts
        const tokenSymbol = getTokenSymbol(token);
        const tokenInfo = getTokenSymbols().includes(tokenSymbol) ? getTokenBySymbol(tokenSymbol) : null;
        const decimals = tokenInfo ? tokenInfo.decimals : 18; // default to 18 if not found

        return (Number(amount) / Math.pow(10, decimals)).toString();
    }

    async function cancelOrder(orderId: string) {
        try {
            const tx = await walletClient.writeContract({
                address: orderId,
                account: account,
                abi: ContractAbi.orderCancel,
                functionName: 'cancelOrder',
                args: [],
                chain: sepolia,
                gas: await estimateGasForContract({
                    address: orderId,
                    account: account,
                    abi: ContractAbi.orderCancel,
                    functionName: 'cancelOrder',
                    args: []
                })
            });
        } catch (error) {
            console.error('Error cancelling order:', error);
        }
    }


    return (
        <div className="w-full overflow-x-auto rounded-xl border border-slate-700/70 bg-slate-900/60 shadow-lg backdrop-blur-sm">
            <div className="flex items-center justify-end px-4 py-2 border-b border-slate-800">
                {isRefreshing && (
                    <span className="text-xs text-blue-300 animate-pulse">Refreshing orders...</span>
                )}
            </div>

            <table className="min-w-full text-sm">
                <thead className="bg-slate-800/70">
                <tr className="border-b border-slate-700">
                    <th className="px-4 py-3 text-left font-semibold text-slate-300">Seller</th>
                    <th className="px-4 py-3 text-left font-semibold text-slate-300">Token A</th>
                    <th className="px-4 py-3 text-left font-semibold text-slate-300">Token B</th>
                    <th className="px-4 py-3 text-right font-semibold text-slate-300">Token A Remaining</th>
                    <th className="px-4 py-3 text-right font-semibold text-slate-300">Token B Remaining</th>
                    <th className="px-4 py-3 text-left font-semibold text-slate-300">Expiration Date</th>
                    <th className="px-4 py-3 text-left font-semibold text-slate-300">Status</th>
                    <th className="px-4 py-3 text-left font-semibold text-slate-300"></th>
                    <th className="px-4 py-3 text-left font-semibold text-slate-300"></th>
                </tr>
                </thead>

                <tbody>
                {orders.length === 0 ? (
                    <tr>
                    <td colSpan={8} className="px-4 py-8 text-center text-slate-400">
                        {isRefreshing ? "Refreshing orders..." : "No orders found."}
                    </td>
                    </tr>
                ) : (
                    orders.map((order) => (
                        <tr key={order.id} className="border-b border-slate-800 last:border-b-0 hover:bg-slate-800/40">
                            <td className="max-w-[220px] truncate px-4 py-3 font-mono text-xs text-slate-300">{order.seller}</td>
                            <td className="px-4 py-3 text-slate-200">{getTokenSymbol(order.tokenA)}</td>
                            <td className="px-4 py-3 text-slate-200">{getTokenSymbol(order.tokenB)}</td>
                            <td className="px-4 py-3 text-right text-slate-200">{decimalizeAmount(order.tokenAAmount.toString(), order.tokenA)}</td>
                            <td className="px-4 py-3 text-right text-slate-200">{decimalizeAmount(order.tokenBAmount.toString(), order.tokenB)}</td>
                            <td className="px-4 py-3 text-slate-300">{formatExpirationDate(order.expirationDate)}</td>
                            <td className="px-4 py-3">
                            <span className={`inline-flex rounded-full px-2.5 py-1 text-xs font-medium ${statusClass[order.status]}`}>
                                {order.status.replace('_', ' ')}
                            </span>
                            </td>
                            <td className="px-4 py-3">
                            <button
                                onClick={() => onOrderClick(order)}
                                disabled={order.status === 'cancelled'}
                                className="rounded-lg bg-blue-600 hover:bg-blue-700 px-3 py-1 text-xs font-medium text-white transition-colors disabled:bg-slate-600 disabled:cursor-not-allowed disabled:opacity-50"
                            >
                                Order
                            </button>
                            </td>
                            <td className="px-4 py-3">
                            <button
                                onClick={() => cancelOrder(order.id)}
                                disabled={order.status === 'cancelled'}
                                className="rounded-lg bg-red-600 hover:bg-red-700 px-3 py-1 text-xs font-medium text-white transition-colors disabled:bg-slate-600 disabled:cursor-not-allowed disabled:opacity-50"
                            >
                                Cancel
                            </button>
                            </td>
                        </tr>
                    ))
                )}
                </tbody>
            </table>
        </div>
    )
}