// SPDX-License-Identifier: MIT
pragma solidity 0.8.30;

interface ISwapentaFactory {
    event PairCreated(address indexed token0, address indexed token1, address pair, uint256 pairCount);
    event TreasuryProposed(address indexed current, address indexed proposed);
    event TreasuryChanged(address indexed previous, address indexed current);

    function treasury() external view returns (address);
    function pendingTreasury() external view returns (address);
    function getPair(address tokenA, address tokenB) external view returns (address);
    function allPairs(uint256 index) external view returns (address);
    function allPairsLength() external view returns (uint256);
    function createPair(address tokenA, address tokenB) external returns (address pair);
    function proposeTreasury(address newTreasury) external;
    function acceptTreasury() external;
}
