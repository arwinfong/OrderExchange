type TokenMetadata = {
    symbol: string;
    name: string;
    decimals: number;
    addresses: Record<number, `0x${string}`>;
};

export const ERC20Tokens: Record<string, TokenMetadata> = {
    USDT: {
        symbol: 'USDT',
        name: 'Tether USD',
        decimals: 6,
        addresses: {
            11155111: '0x7169D38820dfd117C3FA1F22A697dBA58d90BA06',
        },
    },
    USDC: {
        symbol: 'USDC',
        name: 'USD Coin',
        decimals: 6,
        addresses: {
            11155111: '0x1c7D4B196Cb0C7B01d743Fbc6116a902379C7238',
        }
    },
    DAI: {
        symbol: 'DAI',
        name: 'Dai Stablecoin',
        decimals: 18,
        addresses: {
            11155111: '0x3e622317f8C93f7328350cF0B56d9eD4C620C5d6',
        },
    },
    LINK: {
        symbol: 'LINK',
        name: 'Chainlink Token',
        decimals: 18,
        addresses: {
            1: '0x514910771AF9Ca656af840dff83E8264EcF986CA',
        },
    },
    AAVE: {
        symbol: 'AAVE',
        name: 'Aave Token',
        decimals: 18,
        addresses: {
            1: '0x7Fc66500c84A76Ad7e9c93437bFc5Ac33E2DdAE9',
        },
    },
    MKR: {
        symbol: 'MKR',
        name: 'Maker',
        decimals: 18,
        addresses: {
            1: '0x9f8F72aA9304c8B593d555F12eF6589cC3A579A2',
        },
    },
    UNI: {
        symbol: 'UNI',
        name: 'Uniswap',
        decimals: 18,
        addresses: {
            1: '0x1f9840a85d5aF5bf1D1762F925BDADdC4201F984',
        },
    },
    STETH: {
        symbol: 'stETH',
        name: 'Lido Staked Ether',
        decimals: 18,
        addresses: {
            1: '0xae7ab96520DE3A18E5e111B5EaAb095312D7fE84',
        },
    },
    WBTC: {
        symbol: 'WBTC',
        name: 'Wrapped BTC',
        decimals: 8,
        addresses: {
            1: '0x2260FAC5E5542a773Aa44fBCfeDf7C193bc2C599',
        },
    },
    WEWETH: {
        symbol: 'weWETH',
        name: 'Wrapped Ether',
        decimals: 18,
        addresses: {
            1: '0xC02aaA39b223FE8D0A0E5C4F27eAD9083C756Cc2',
        },
    },
};

export const getTokenSymbols = () => Object.keys(ERC20Tokens);

export const getTokenBySymbol = (symbol: string) => ERC20Tokens[symbol];

export const getTokenAddress = (symbol: string, chainId: number) => {
    const token = getTokenBySymbol(symbol);
    if (!token) return undefined;
    return token.addresses[chainId];
};

export const getTokenSymbolByAddress = (address: string) => {
    const normalized = address.toLowerCase();
    const entry = Object.entries(ERC20Tokens).find(([, token]) =>
        Object.values(token.addresses).some((tokenAddress) => tokenAddress.toLowerCase() === normalized)
    );
    return entry ? entry[0] : undefined;
};
