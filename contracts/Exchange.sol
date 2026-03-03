// SPDX-License-Identifier: UNLICENSED
pragma solidity ^0.8.32;

import {Order} from "./Order.sol";
import {ERC20} from "@openzeppelin/contracts/token/ERC20/ERC20.sol";
import {EIP712} from "@openzeppelin/contracts/utils/cryptography/EIP712.sol";
import {ECDSA} from "@openzeppelin/contracts/utils/cryptography/ECDSA.sol";

contract Exchange is EIP712 {
    using ECDSA for bytes32;

    struct CreateOrderData {
        address seller;
        string label;
        ERC20 tokenA;
        ERC20 tokenB;
        uint256 amountA;
        uint256 amountB;
        uint256 orderDuration;
        uint256 nonce;
        bytes witness;
    }

    bytes32 public constant CREATE_ORDER_TYPEHASH =
        keccak256(
            "CreateOrder(address seller,string label,address tokenA,address tokenB,uint256 amountA,uint256 amountB,uint256 orderDuration,uint256 nonce,bytes32 witnessHash)"
        );

    mapping(address => uint256) public nonces;

    event OrderDeployed(
        address indexed order,
        address indexed seller,
        string label,
        ERC20 tokenA,
        ERC20 tokenB,
        uint256 amountA,
        uint256 amountB,
        uint256 orderDuration,
        uint256 nonce,
        bytes witness
    );

    constructor() EIP712("Exchange", "1") {}

    function verifyPermit(
        CreateOrderData calldata data,
        bytes calldata _signature
    ) public view returns (bool) {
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
        bytes32 digest = _hashTypedDataV4(structHash);
        return ECDSA.recover(digest, _signature) == data.seller;
    }

    function createOrder(
        CreateOrderData calldata data,
        bytes calldata signature
    ) external {
        require(verifyPermit(data, signature), "Invalid signature");

        Order order = new Order(data.seller, data.orderDuration, data.tokenA, data.tokenB, data.amountA, data.amountB);

        emit OrderDeployed(
            address(order),
            data.seller,
            data.label,
            data.tokenA,
            data.tokenB,
            data.amountA,
            data.amountB,
            data.orderDuration,
            data.nonce,
            data.witness
        );
    }
}