// SPDX-License-Identifier: MIT
pragma solidity 0.8.30;

import {Base} from "./Base.sol";
import {SwapentaPair} from "../src/SwapentaPair.sol";
import {SwapentaMath} from "../src/libraries/SwapentaMath.sol";
import {MockToken, BlockingToken} from "./mocks/Tokens.sol";

contract FeesTest is Base {
    function _fees(SwapentaPair pair, address token) internal view returns (uint256) {
        return token == pair.token0() ? pair.protocolFee0() : pair.protocolFee1();
    }

    /// The owner's worked example: 1,000 in, 3 in fees, 2.5 to providers and 0.5 to the treasury.
    function test_oneThousandInSplitsTwoAndAHalfAndAHalf() public {
        add(alice, address(tokenA), address(tokenB), 1_000_000e18, 1_000_000e18);
        SwapentaPair pair = pairOf(address(tokenA), address(tokenB));

        uint256 out = sell(bob, address(tokenA), address(tokenB), 1_000e18);
        // Independent formula: only 997 of the 1,000 takes part in pricing.
        assertEq(out, uint256(997e18) * 1_000_000e18 / (1_000_000e18 + 997e18));
        assertEq(_fees(pair, address(tokenA)), 0.5e18);
        assertEq(_fees(pair, address(tokenB)), 0);

        pair.collectProtocolFee(address(tokenA));
        assertEq(tokenA.balanceOf(treasury), 0.5e18);
        assertEq(_fees(pair, address(tokenA)), 0);
        // The remaining 999.5 (997 traded + 2.5 fee) belongs to the pool.
        assertEq(tokenA.balanceOf(address(pair)), 1_000_000e18 + 999.5e18);
    }

    function test_feesAccrueInBothTokens() public {
        add(alice, address(tokenA), address(tokenB), 1_000e18, 1_000e18);
        SwapentaPair pair = pairOf(address(tokenA), address(tokenB));
        sell(bob, address(tokenA), address(tokenB), 10e18);
        sell(bob, address(tokenB), address(tokenA), 20e18);
        assertEq(_fees(pair, address(tokenA)), 0.005e18);
        assertEq(_fees(pair, address(tokenB)), 0.01e18);
    }

    function test_anyoneCanCollectButOnlyTreasuryReceives() public {
        add(alice, address(tokenA), address(tokenB), 1_000e18, 1_000e18);
        sell(bob, address(tokenA), address(tokenB), 100e18);
        SwapentaPair pair = pairOf(address(tokenA), address(tokenB));
        uint256 before = tokenA.balanceOf(attacker);
        vm.prank(attacker);
        pair.collectProtocolFee(address(tokenA));
        assertEq(tokenA.balanceOf(attacker), before);
        assertEq(tokenA.balanceOf(treasury), 0.05e18);
        vm.expectRevert(SwapentaPair.InvalidToken.selector);
        pair.collectProtocolFee(address(wqms));
    }

    function test_collectingLeavesReservesUntouched() public {
        add(alice, address(tokenA), address(tokenB), 1_000e18, 1_000e18);
        sell(bob, address(tokenA), address(tokenB), 100e18);
        SwapentaPair pair = pairOf(address(tokenA), address(tokenB));
        (uint256 r0, uint256 r1) = pair.getReserves();
        pair.collectProtocolFee(address(tokenA));
        (uint256 s0, uint256 s1) = pair.getReserves();
        assertEq(r0, s0);
        assertEq(r1, s1);
        assertSolvent(pair);
    }

    /// A treasury that a token refuses to pay must not stop trading or withdrawals.
    function test_blockedTreasuryDoesNotBlockUsers() public {
        BlockingToken token = new BlockingToken();
        fund(token, alice);
        uint256 lp = add(alice, address(token), address(tokenB), 1_000e18, 1_000e18);
        token.setBlocked(treasury);
        SwapentaPair pair = pairOf(address(token), address(tokenB));
        sell(alice, address(token), address(tokenB), 10e18);
        vm.expectRevert("blocked");
        pair.collectProtocolFee(address(token));

        vm.startPrank(alice);
        pair.approve(address(router), lp);
        router.removeLiquidity(address(token), address(tokenB), lp, 0, 0, alice, block.timestamp, false);
        vm.stopPrank();
        assertEq(pair.balanceOf(alice), 0);
    }

    function testFuzz_feeIsNeverAboveTheAdvertisedShare(uint256 amount) public {
        amount = bound(amount, 2, 1e27);
        add(alice, address(tokenA), address(tokenB), 1e24, 1e24);
        SwapentaPair pair = pairOf(address(tokenA), address(tokenB));
        sell(bob, address(tokenA), address(tokenB), amount);
        assertEq(_fees(pair, address(tokenA)), amount * 5 / 10_000);
        assertSolvent(pair);
    }

    /// Providers gain from volume that returns the price to where it started.
    function test_providersEarnTheirShare() public {
        uint256 lp = add(alice, address(tokenA), address(tokenB), 1_000e18, 1_000e18);
        for (uint256 i; i < 20; ++i) {
            uint256 out = sell(bob, address(tokenA), address(tokenB), 50e18);
            sell(bob, address(tokenB), address(tokenA), out);
        }
        SwapentaPair pair = pairOf(address(tokenA), address(tokenB));
        vm.startPrank(alice);
        pair.approve(address(router), lp);
        (uint256 a, uint256 b) =
            router.removeLiquidity(address(tokenA), address(tokenB), lp, 0, 0, alice, block.timestamp, false);
        vm.stopPrank();
        assertGt(a, 1_000e18);
        assertGe(a * b, 1_000e18 * 1_000e18);
    }

    function testFuzz_exactOutputQuoteIsEnoughAndTight(uint256 rIn, uint256 rOut, uint256 out) public pure {
        rIn = bound(rIn, 1e3, 1e30);
        rOut = bound(rOut, 1e3, 1e30);
        out = bound(out, 1, rOut - 1);
        uint256 needed = SwapentaMath.getAmountIn(out, rIn, rOut);
        // A pair stores reserves as uint112, so a larger input is rejected there and has no price to check.
        vm.assume(needed <= type(uint112).max);
        assertGe(SwapentaMath.getAmountOut(needed, rIn, rOut), out, "quote too small");
        if (needed > 2) assertLe(SwapentaMath.getAmountOut(needed - 2, rIn, rOut), out, "quote too large");
    }
}
