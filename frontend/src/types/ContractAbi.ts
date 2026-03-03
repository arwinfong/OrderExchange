import { parseAbiItem } from "viem";

const ABI_EVENT = parseAbiItem(
    "event OrderDeployed(address indexed order, address indexed seller, string label, address tokenA, address tokenB, uint256 amountA, uint256 amountB, uint256 orderDuration, uint256 nonce, bytes witness)"
);

const ABI_PLACE_EVENT = parseAbiItem(
    "event OrderPlaced(address indexed order, address indexed buyer, address tokenA, address tokenB, uint256 amountA, uint256 amountB)"
);

const ABI_CREATE_ORDER = [
    {
        "type": "function",
        "name": "createOrder",
        "stateMutability": "nonpayable",
        "inputs": [
            {
                "name": "data",
                "type": "tuple",
                "components": [
                    { name: "seller", type: "address" },
                    { name: "label", type: "string" },
                    { name: "tokenA", type: "address" },
                    { name: "tokenB", type: "address" },
                    { name: "amountA", type: "uint256" },
                    { name: "amountB", type: "uint256" },
                    { name: "orderDuration", type: "uint256" },
                    { name: "nonce", type: "uint256" },
                    { name: "witness", type: "bytes" }
                ]
            },
            { name: "signature", type: "bytes" }
        ],
        "outputs": []
    }
]

const ABI_PLACE_ORDER = [
    {
        "type": "function",
        "name": "placeOrder",
        "stateMutability": "nonpayable",
        "inputs": [
            { name: "tokenA", type: "address" },
            { name: "tokenB", type: "address" },
            { name: "amountA", type: "uint256" },
            { name: "amountB", type: "uint256" },
            { name: "signature", type: "bytes" }
        ],
        "outputs": []
    }
]

const ABI_ORDER_READ = [
    {
        type: "function",
        name: "seller",
        stateMutability: "view",
        inputs: [],
        outputs: [{ type: "address" }]
    },
    {
        type: "function",
        name: "label",
        stateMutability: "view",
        inputs: [],
        outputs: [{ type: "string" }]
    },
    {
        type: "function",
        name: "tokenA",
        stateMutability: "view",
        inputs: [],
        outputs: [{ type: "address" }]
    },
    {
        type: "function",
        name: "tokenB",
        stateMutability: "view",
        inputs: [],
        outputs: [{ type: "address" }]
    },
    {
        type: "function",
        name: "amountA",
        stateMutability: "view",
        inputs: [],
        outputs: [{ type: "uint256" }]
    },
    {
        type: "function",
        name: "amountB",
        stateMutability: "view",
        inputs: [],
        outputs: [{ type: "uint256" }]
    },
    {
        type: "function",
        name: "expirationTime",
        stateMutability: "view",
        inputs: [],
        outputs: [{ type: "uint256" }]
    },
    {
        type: "function",
        name: "nonce",
        stateMutability: "view",
        inputs: [],
        outputs: [{ type: "uint256" }]
    },
    {
        type: "function",
        name: "witness",
        stateMutability: "view",
        inputs: [],
        outputs: [{ type: "bytes" }]
    },
    {
        type: "function",
        name: "cancelled",
        stateMutability: "view",
        inputs: [],
        outputs: [{ type: "bool" }]
    }
]

const ABI_ORDER_CANCEL = [
    {
        "type": "function",
        "name": "cancelOrder",
        "inputs": [],
        "outputs": []
    }
]

export const ContractAbi = {
    event: ABI_EVENT,
    placeEvent: ABI_PLACE_EVENT,
    createOrder: ABI_CREATE_ORDER,
    placeOrder: ABI_PLACE_ORDER,
    orderRead: ABI_ORDER_READ,
    orderCancel: ABI_ORDER_CANCEL
}