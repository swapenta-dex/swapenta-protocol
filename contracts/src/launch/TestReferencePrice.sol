// SPDX-License-Identifier: MIT
pragma solidity 0.8.30;

import {IPriceSource} from "./IPriceSource.sol";

/// @title A made-up QMS price, for QMS Testnet only
/// @notice QMS has no dollar price that can be trusted yet. This is a fixed number for testing. It is not a market price,
///         not an oracle, and it is never valid on another network: there it refuses to answer.
/// @dev Nobody can change it. A mainnet version needs an independent oracle instead of this contract.
contract TestReferencePrice is IPriceSource {
    /// @notice The made-up number: dollars for one test QMS, with 18 decimals.
    uint256 public immutable USD;
    uint256 public constant QMS_TESTNET = 19480;

    error TestnetOnly();

    constructor(uint256 usd) {
        if (block.chainid != QMS_TESTNET) revert TestnetOnly();
        USD = usd;
    }

    function usdPerQms() external view returns (uint256 usd, uint256 updatedAt) {
        if (block.chainid != QMS_TESTNET) revert TestnetOnly();
        return (USD, block.timestamp);
    }
}
