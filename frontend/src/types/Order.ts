export interface OrderProps {
    id: string
    tx: string
    seller: string
    tokenA: string
    tokenB: string
    tokenAAmount: string | number
    tokenBAmount: string | number
    expirationDate: string
    status: OrderStatus
}            

export const OrderStatus = {
    Active: 'active',
    Cancelled: 'cancelled'
} as const;

export type OrderStatus = typeof OrderStatus[keyof typeof OrderStatus];