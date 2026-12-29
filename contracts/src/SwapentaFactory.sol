// SPDX-License-Identifier: MIT
pragma solidity 0.8.30;

import {ISwapentaFactory} from "./interfaces/ISwapentaFactory.sol";
import {SwapentaPair} from "./SwapentaPair.sol";

/// @title Swapenta factory
/// @notice Creates one pair per token pairing and records where protocol fees go.
/// @dev The only privileged action is handing the treasury role to a new address, done by the treasury itself and
///      confirmed by the new one. Fee rates are constants in `SwapentaMath`.
contract SwapentaFactory is ISwapentaFactory {
    address public treasury;
    address public pendingTreasury;
    mapping(address tokenA => mapping(address tokenB => address pair)) public getPair;
    address[] public allPairs;

    error IdenticalTokens();
    error NotAContract(address token);
    error PairExists(address pair);
    error Unauthorized();
    error ZeroAddress();

    constructor(address treasury_) {
        if (treasury_ == address(0)) revert ZeroAddress();
        treasury = treasury_;
        emit TreasuryChanged(address(0), treasury_);
    }

    function allPairsLength() external view returns (uint256) {
        return allPairs.length;
    }

    function createPair(address tokenA, address tokenB) external returns (address pair) {
        if (tokenA == tokenB) revert IdenticalTokens();
        if (tokenA.code.length == 0) revert NotAContract(tokenA);
        if (tokenB.code.length == 0) revert NotAContract(tokenB);
        if (getPair[tokenA][tokenB] != address(0)) revert PairExists(getPair[tokenA][tokenB]);

        (address token0, address token1) = tokenA < tokenB ? (tokenA, tokenB) : (tokenB, tokenA);
        pair = address(new SwapentaPair{salt: keccak256(abi.encode(token0, token1))}(token0, token1));
        getPair[token0][token1] = pair;
        getPair[token1][token0] = pair;
        allPairs.push(pair);
        emit PairCreated(token0, token1, pair, allPairs.length);
    }

    /// @notice First step of moving the treasury. Proposing address(0) cancels a pending proposal.
    function proposeTreasury(address newTreasury) external {
        if (msg.sender != treasury) revert Unauthorized();
        pendingTreasury = newTreasury;
        emit TreasuryProposed(msg.sender, newTreasury);
    }

    /// @notice Second step, called from the new address to prove that it is reachable.
    function acceptTreasury() external {
        if (msg.sender != pendingTreasury) revert Unauthorized();
        emit TreasuryChanged(treasury, msg.sender);
        treasury = msg.sender;
        pendingTreasury = address(0);
    }
}
