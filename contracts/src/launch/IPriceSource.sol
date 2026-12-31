// SPDX-License-Identifier: MIT
pragma solidity 0.8.30;

/// @notice Where the dollar price of QMS comes from. Nobody who creates a token can influence it.
interface IPriceSource {
    /// @return usd Dollars for one QMS, with 18 decimals.
    /// @return updatedAt When that price was last set.
    function usdPerQms() external view returns (uint256 usd, uint256 updatedAt);
}
