// SPDX-License-Identifier: UNLICENSED
pragma solidity ^0.8.32;

import {ERC20} from "@openzeppelin/contracts/token/ERC20/ERC20.sol";
import {EIP712} from "@openzeppelin/contracts/utils/cryptography/EIP712.sol";
import {ECDSA} from "@openzeppelin/contracts/utils/cryptography/ECDSA.sol";
import {SafeERC20} from "@openzeppelin/contracts/token/ERC20/utils/SafeERC20.sol";

contract Order is EIP712 {
    using ECDSA for bytes32;
    using SafeERC20 for ERC20;

    address public seller;
    ERC20 public tokenA;
    ERC20 public tokenB;
    uint256 public amountA;
    uint256 public amountB;
    uint256 public expirationTime;
    uint256 public nonce;
    bool public cancelled;

    bytes32 public constant FILL_TYPEHASH =
        keccak256(
            "Fill(address buyer,address tokenA,address tokenB,uint256 amountA,uint256 amountB,uint256 expirationTime,uint256 nonce)"
        );

    event OrderPlaced(address indexed order, address indexed buyer, ERC20 tokenA, ERC20 tokenB, uint256 amountA, uint256 amountB);
    event OrderCancelled(address indexed seller);

    constructor(
        address _seller,
        uint256 _orderDuration,
        ERC20 _tokenA,
        ERC20 _tokenB,
        uint256 _amountA,
        uint256 _amountB
    ) EIP712("Order", "1") {
        require(_seller != address(0), "Invalid seller");
        require(address(_tokenA) != address(0) && address(_tokenB) != address(0), "Invalid token");
        require(_amountA > 0 && _amountB > 0, "Invalid amount");
        require(_orderDuration > 0, "Invalid duration");

        seller = _seller;
        tokenA = _tokenA;
        tokenB = _tokenB;
        amountA = _amountA;
        amountB = _amountB;
        expirationTime = block.timestamp + _orderDuration;
    }

    function id() external view returns (address) {
        return address(this);
    }

    function placeOrder(
        ERC20 _tokenA,
        ERC20 _tokenB,
        uint256 _amountA,
        uint256 _amountB,
        bytes calldata _buyerSignature
    ) external {
        require(!cancelled, "Order is cancelled");
        require(block.timestamp < expirationTime, "Order expired");

        require(address(_tokenA) == address(tokenA), "Invalid tokenA");
        require(address(_tokenB) == address(tokenB), "Invalid tokenB");

        // Check exchange ratio
        require(_amountA * amountB == _amountB * amountA, "Invalid exchange ratio");

        require(_amountA <= amountA, "Insufficient amountA remaining");
        require(_amountB <= amountB, "Insufficient amountB remaining");

        require(_tokenB.balanceOf(msg.sender) >= _amountB, "Buyer has insufficient balance of tokenB");
        require(_tokenB.allowance(msg.sender, address(this)) >= _amountB, "Buyer has not approved tokenB transfer");
        require(_tokenA.balanceOf(seller) >= _amountA, "Seller has insufficient balance of tokenA");
        require(_tokenA.allowance(seller, address(this)) >= _amountA, "Seller has not approved tokenA transfer");

        // Buyer must sign fill intent
        bytes32 structHash = keccak256(
            abi.encode(
                FILL_TYPEHASH,
                msg.sender,
                address(_tokenA),
                address(_tokenB),
                _amountA,
                _amountB,
                expirationTime,
                nonce
            )
        );
        bytes32 digest = _hashTypedDataV4(structHash);
        require(ECDSA.recover(digest, _buyerSignature) == msg.sender, "Invalid buyer signature");

        amountA -= _amountA;
        amountB -= _amountB;
        nonce++;

        // use safeTransferFrom instead of transferFrom for safety
        // https://bailsec.io/tpost/fcbcvm85l1-understanding-safetransfer-in-soliditys
        _tokenB.safeTransferFrom(msg.sender, seller, _amountB);
        _tokenA.safeTransferFrom(seller, msg.sender, _amountA);

        if (amountA == 0) cancelled = true;

        address orderAddress = address(this);
        emit OrderPlaced(orderAddress, msg.sender, _tokenA, _tokenB, _amountA, _amountB);
 
    }

    function cancelOrder() external {
        require(msg.sender == seller, "Only seller can cancel the order");
        require(!cancelled, "Order already cancelled");
        cancelled = true;
        emit OrderCancelled(msg.sender);
    }
}