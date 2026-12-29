// SPDX-License-Identifier: MIT
pragma solidity 0.8.30;

/// @notice Constant-product pricing shared by the pair and the router, so quotes and execution cannot drift apart.
library SwapentaMath {
    uint256 internal constant BPS = 10_000;
    /// @dev 0.30% of the input stays out of the price calculation...
    uint256 internal constant TOTAL_FEE_BPS = 30;
    /// @dev ...of which 0.05% goes to the treasury. The other 0.25% stays in the pool for liquidity providers.
    uint256 internal constant PROTOCOL_FEE_BPS = 5;

    error InsufficientInput();
    error InsufficientOutput();
    error InsufficientLiquidity();

    /// @notice Output for an exact input, rounded down in favour of the pool.
    function getAmountOut(uint256 amountIn, uint256 reserveIn, uint256 reserveOut) internal pure returns (uint256) {
        if (amountIn == 0) revert InsufficientInput();
        if (reserveIn == 0 || reserveOut == 0) revert InsufficientLiquidity();
        uint256 inputAfterFee = amountIn * (BPS - TOTAL_FEE_BPS);
        return (inputAfterFee * reserveOut) / (reserveIn * BPS + inputAfterFee);
    }

    /// @notice Input needed for at least `amountOut`, rounded up in favour of the pool.
    function getAmountIn(uint256 amountOut, uint256 reserveIn, uint256 reserveOut) internal pure returns (uint256) {
        if (amountOut == 0) revert InsufficientOutput();
        if (reserveIn == 0 || amountOut >= reserveOut) revert InsufficientLiquidity();
        return (reserveIn * amountOut * BPS) / ((reserveOut - amountOut) * (BPS - TOTAL_FEE_BPS)) + 1;
    }

    /// @notice Amount of B that matches `amountA` at the pool's current ratio.
    function quote(uint256 amountA, uint256 reserveA, uint256 reserveB) internal pure returns (uint256) {
        return (amountA * reserveB) / reserveA;
    }
}
