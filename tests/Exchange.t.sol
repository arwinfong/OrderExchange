// SPDX-License-Identifier: UNLICENSED
pragma solidity ^0.8.32;

import {Test} from "forge-std/Test.sol";
import {Exchange} from "contracts/Exchange.sol";
import {ERC20} from "@openzeppelin/contracts/token/ERC20/ERC20.sol";

contract TestERC20 is ERC20 {
    constructor(string memory name, string memory symbol) ERC20(name, symbol) {
        _mint(msg.sender, 1_000_000e18);
    }
}

contract ExchangeTest is Test {
    Exchange exchange;
    TestERC20 tokenA;
    TestERC20 tokenB;

    uint256 sellerPk = 0xA11CE;
    uint256 malloryPk = 0xB0B;
    address seller;
    address mallory;

    bytes32 private constant DOMAIN_TYPEHASH =
        keccak256("EIP712Domain(string name,string version,uint256 chainId,address verifyingContract)");

    bytes32 private constant CREATE_ORDER_TYPEHASH =
        keccak256(
            "CreateOrder(address seller,string label,address tokenA,address tokenB,uint256 amountA,uint256 amountB,uint256 orderDuration,uint256 nonce,bytes32 witnessHash)"
        );

    function setUp() public {
        exchange = new Exchange();
        tokenA = new TestERC20("Token A", "TKNA");
        tokenB = new TestERC20("Token B", "TKNB");
        seller = vm.addr(sellerPk);
        mallory = vm.addr(malloryPk);
    }

    function _signCreateOrder(
        Exchange.CreateOrderData memory data,
        uint256 pk
    ) internal view returns (bytes memory) {
        bytes32 structHash = keccak256(
            abi.encode(
                CREATE_ORDER_TYPEHASH,
                data.seller,
                keccak256(bytes(data.label)),
                address(data.tokenA),
                address(data.tokenB),
                data.amountA,
                data.amountB,
                data.orderDuration,
                data.nonce,
                keccak256(data.witness)
            )
        );

        bytes32 domainSeparator = keccak256(
            abi.encode(
                DOMAIN_TYPEHASH,
                keccak256(bytes("Exchange")),
                keccak256(bytes("1")),
                block.chainid,
                address(exchange)
            )
        );

        bytes32 digest = keccak256(abi.encodePacked("\x19\x01", domainSeparator, structHash));
        (uint8 v, bytes32 r, bytes32 s) = vm.sign(pk, digest);
        return abi.encodePacked(r, s, v);
    }

    function test_CreateOrder_EIP712() public {
        Exchange.CreateOrderData memory data = Exchange.CreateOrderData({
            seller: seller,
            label: "Order-1",
            tokenA: tokenA,
            tokenB: tokenB,
            amountA: 100e18,
            amountB: 50e18,
            orderDuration: 1 days,
            nonce: 0,
            witness: bytes("w1")
        });

        bytes memory sig = _signCreateOrder(data, sellerPk);

        assertTrue(exchange.verifyPermit(data, sig));
        exchange.createOrder(data, sig);
    }

    function test_CreateOrder_InvalidSignature() public {
        Exchange.CreateOrderData memory data = Exchange.CreateOrderData({
            seller: seller,
            label: "Order-1",
            tokenA: tokenA,
            tokenB: tokenB,
            amountA: 100e18,
            amountB: 50e18,
            orderDuration: 1 days,
            nonce: 0,
            witness: bytes("w1")
        });

        bytes memory badSig = _signCreateOrder(data, malloryPk);

        vm.expectRevert("Invalid signature");
        exchange.createOrder(data, badSig);
    }
}