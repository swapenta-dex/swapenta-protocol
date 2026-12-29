// SPDX-License-Identifier: MIT
pragma solidity 0.8.30;

import {Base} from "./Base.sol";
import {SwapentaPair} from "../src/SwapentaPair.sol";
import {SwapentaRouter} from "../src/SwapentaRouter.sol";
import {SwapentaMath} from "../src/libraries/SwapentaMath.sol";
import {MockToken, FeeToken, NoReturnToken} from "./mocks/Tokens.sol";

contract RouterTest is Base {
    address private a;
    address private b;
    address private w;

    function setUp() public override {
        super.setUp();
        (a, b, w) = (address(tokenA), address(tokenB), address(wqms));
    }

    function _addNative(address user, uint256 tokens, uint256 native) private returns (uint256 lp) {
        vm.prank(user);
        (,, lp) = router.addLiquidity{value: native}(a, w, tokens, native, 0, 0, user, block.timestamp);
    }

    // --- Liquidity ---

    function test_firstDepositCreatesPoolAndLocksShares() public {
        uint256 lp = add(alice, a, b, 400e18, 100e18);
        SwapentaPair pair = pairOf(a, b);
        assertEq(lp, 200e18 - 1_000);
        assertEq(pair.balanceOf(pair.LOCKED_SHARES()), 1_000);
        assertEq(pair.totalSupply(), 200e18);
        assertRouterEmpty();
    }

    function test_secondDepositUsesPoolRatioOnly() public {
        add(alice, a, b, 400e18, 100e18);
        uint256 beforeA = tokenA.balanceOf(bob);
        vm.prank(bob);
        (uint256 usedA, uint256 usedB,) = router.addLiquidity(a, b, 1_000e18, 50e18, 0, 0, bob, block.timestamp);
        assertEq(usedA, 200e18);
        assertEq(usedB, 50e18);
        assertEq(beforeA - tokenA.balanceOf(bob), 200e18);
        vm.prank(bob);
        (usedA, usedB,) = router.addLiquidity(a, b, 40e18, 50e18, 0, 0, bob, block.timestamp);
        assertEq(usedA, 40e18);
        assertEq(usedB, 10e18);
    }

    function test_addLiquidityHonoursMinimums() public {
        add(alice, a, b, 400e18, 100e18);
        vm.startPrank(bob);
        vm.expectRevert(abi.encodeWithSelector(SwapentaRouter.InsufficientAmount.selector, a, 200e18, 201e18));
        router.addLiquidity(a, b, 1_000e18, 50e18, 201e18, 0, bob, block.timestamp);
        vm.expectRevert(abi.encodeWithSelector(SwapentaRouter.InsufficientAmount.selector, b, 10e18, 11e18));
        router.addLiquidity(a, b, 40e18, 50e18, 0, 11e18, bob, block.timestamp);
    }

    function test_nativeLiquidityRefundsAndUnwraps() public {
        _addNative(alice, 100e18, 10 ether);
        uint256 before = bob.balance;
        uint256 lp = _addNative(bob, 50e18, 9 ether);
        assertEq(before - bob.balance, 5 ether);
        assertRouterEmpty();

        SwapentaPair pair = pairOf(a, w);
        vm.startPrank(bob);
        pair.approve(address(router), lp);
        (uint256 outA, uint256 outQ) = router.removeLiquidity(a, w, lp, 0, 0, bob, block.timestamp, true);
        vm.stopPrank();
        assertApproxEqAbs(outA, 50e18, 10);
        assertEq(bob.balance, before - 5 ether + outQ);
        assertRouterEmpty();
    }

    function test_nativeLiquidityWorksWithWqmsFirst() public {
        vm.prank(alice);
        router.addLiquidity{value: 10 ether}(w, a, 10 ether, 100e18, 0, 0, alice, block.timestamp);
        assertEq(wqms.balanceOf(address(pairOf(a, w))), 10 ether);
    }

    function test_nativeLiquidityRejectsWrongValue() public {
        _addNative(alice, 100e18, 10 ether);
        vm.startPrank(bob);
        vm.expectRevert(SwapentaRouter.InvalidNativePayment.selector);
        router.addLiquidity{value: 6 ether}(a, w, 50e18, 5 ether, 0, 0, bob, block.timestamp);
        vm.expectRevert(SwapentaRouter.InvalidNativePayment.selector);
        router.addLiquidity{value: 1 ether}(a, b, 50e18, 1 ether, 0, 0, bob, block.timestamp);
        vm.expectRevert();
        router.addLiquidity{value: 1 ether}(a, w, 50e18, 5 ether, 0, 0, bob, block.timestamp);
    }

    function test_removeLiquidityHonoursMinimumsAndUnwrapRules() public {
        uint256 lp = add(alice, a, b, 100e18, 100e18);
        SwapentaPair pair = pairOf(a, b);
        vm.startPrank(alice);
        pair.approve(address(router), lp);
        vm.expectRevert(abi.encodeWithSelector(SwapentaRouter.InsufficientAmount.selector, a, lp, 101e18));
        router.removeLiquidity(a, b, lp, 101e18, 0, alice, block.timestamp, false);
        vm.expectRevert(abi.encodeWithSelector(SwapentaRouter.InsufficientAmount.selector, b, lp, 101e18));
        router.removeLiquidity(a, b, lp, 0, 101e18, alice, block.timestamp, false);
        vm.expectRevert(SwapentaRouter.InvalidPath.selector);
        router.removeLiquidity(a, b, lp, 0, 0, alice, block.timestamp, true);
    }

    function testFuzz_depositThenWithdrawNeverProfits(uint256 x, uint256 y, uint256 share) public {
        add(alice, a, b, 123e18, 77e18);
        x = bound(x, 1e6, 1e26);
        y = bound(y, 1e6, 1e26);
        (uint256 beforeA, uint256 beforeB) = (tokenA.balanceOf(bob), tokenB.balanceOf(bob));
        uint256 lp = add(bob, a, b, x, y);
        share = bound(share, lp / 2 + 1, lp);
        SwapentaPair pair = pairOf(a, b);
        vm.startPrank(bob);
        pair.approve(address(router), lp);
        router.removeLiquidity(a, b, share, 0, 0, bob, block.timestamp, false);
        vm.stopPrank();
        assertLe(tokenA.balanceOf(bob), beforeA);
        assertLe(tokenB.balanceOf(bob), beforeB);
        assertSolvent(pair);
    }

    // --- Swaps ---

    function test_quoteEqualsExecution() public {
        add(alice, a, b, 1_000e18, 500e18);
        uint256 quoted = router.getAmountsOut(7e18, path(a, b))[1];
        assertEq(sell(bob, a, b, 7e18), quoted);
    }

    function test_swapEnforcesMinimumOutput() public {
        add(alice, a, b, 1_000e18, 1_000e18);
        uint256 quoted = router.getAmountsOut(10e18, path(a, b))[1];
        vm.prank(bob);
        vm.expectRevert(abi.encodeWithSelector(SwapentaRouter.InsufficientOutput.selector, quoted, quoted + 1));
        router.swapExactInput(10e18, quoted + 1, path(a, b), bob, block.timestamp, false);
    }

    /// The victim's minimum holds even when someone trades ahead of them.
    function test_sandwichCannotBreakTheMinimum() public {
        add(alice, a, b, 1_000e18, 1_000e18);
        uint256 min = router.getAmountsOut(10e18, path(a, b))[1] * 995 / 1_000;
        sell(attacker, a, b, 100e18);
        vm.prank(bob);
        vm.expectPartialRevert(SwapentaRouter.InsufficientOutput.selector);
        router.swapExactInput(10e18, min, path(a, b), bob, block.timestamp, false);
    }

    function test_expiredTransactionsFail() public {
        uint256 lp = add(alice, a, b, 1_000e18, 1_000e18);
        uint256 past = block.timestamp - 1;
        bytes memory expired = abi.encodeWithSelector(SwapentaRouter.Expired.selector, past);
        vm.startPrank(alice);
        vm.expectRevert(expired);
        router.swapExactInput(1e18, 0, path(a, b), alice, past, false);
        vm.expectRevert(expired);
        router.swapExactOutput(1e18, 2e18, path(a, b), alice, past, false);
        vm.expectRevert(expired);
        router.addLiquidity(a, b, 1e18, 1e18, 0, 0, alice, past);
        vm.expectRevert(expired);
        router.removeLiquidity(a, b, lp, 0, 0, alice, past, false);
    }

    function test_zeroRecipientAndBadPathsFail() public {
        add(alice, a, b, 1_000e18, 1_000e18);
        vm.startPrank(bob);
        vm.expectRevert(SwapentaRouter.ZeroAddress.selector);
        router.swapExactInput(1e18, 0, path(a, b), address(0), block.timestamp, false);
        vm.expectRevert(SwapentaRouter.InvalidPath.selector);
        router.swapExactInput(1e18, 0, new address[](1), bob, block.timestamp, false);
        vm.expectRevert(SwapentaRouter.InvalidPath.selector);
        router.swapExactInput(1e18, 0, path(a, b), bob, block.timestamp, true);
        vm.expectRevert(abi.encodeWithSelector(SwapentaRouter.PairNotFound.selector, a, w));
        router.swapExactInput(1e18, 0, path(a, w), bob, block.timestamp, false);
        vm.expectRevert(SwapentaRouter.ZeroAddress.selector);
        new SwapentaRouter(address(0), w);
        vm.expectRevert(SwapentaRouter.ZeroAddress.selector);
        new SwapentaRouter(address(factory), address(0));
    }

    function testFuzz_exactOutputDeliversWithinMaximum(uint256 out) public {
        add(alice, a, b, 1_000e18, 700e18);
        out = bound(out, 1, 600e18);
        uint256 quoted = router.getAmountsIn(out, path(a, b))[0];
        (uint256 beforeA, uint256 beforeB) = (tokenA.balanceOf(bob), tokenB.balanceOf(bob));
        vm.prank(bob);
        uint256 spent = router.swapExactOutput(out, quoted, path(a, b), bob, block.timestamp, false);
        assertEq(spent, quoted);
        assertEq(beforeA - tokenA.balanceOf(bob), quoted);
        assertGe(tokenB.balanceOf(bob) - beforeB, out);
    }

    function test_exactOutputEnforcesMaximum() public {
        add(alice, a, b, 1_000e18, 1_000e18);
        uint256 quoted = router.getAmountsIn(10e18, path(a, b))[0];
        vm.prank(bob);
        vm.expectRevert(abi.encodeWithSelector(SwapentaRouter.ExcessiveInput.selector, quoted, quoted - 1));
        router.swapExactOutput(10e18, quoted - 1, path(a, b), bob, block.timestamp, false);
    }

    function test_multiHopThroughWqmsBothDirections() public {
        _addNative(alice, 1_000e18, 100 ether);
        vm.prank(alice);
        router.addLiquidity{value: 100 ether}(b, w, 2_000e18, 100 ether, 0, 0, alice, block.timestamp);
        uint256[] memory quoted = router.getAmountsOut(10e18, path(a, w, b));
        vm.startPrank(bob);
        assertEq(router.swapExactInput(10e18, quoted[2], path(a, w, b), bob, block.timestamp, false), quoted[2]);
        router.swapExactOutput(5e18, 100e18, path(b, w, a), bob, block.timestamp, false);
        vm.stopPrank();
        assertRouterEmpty();
    }

    function test_nativeSwapsInAndOut() public {
        _addNative(alice, 1_000e18, 100 ether);
        uint256 native = bob.balance;
        uint256 tokens = tokenA.balanceOf(bob);
        vm.startPrank(bob);
        uint256 got = router.swapExactInput{value: 1 ether}(1 ether, 0, path(w, a), bob, block.timestamp, false);
        assertEq(bob.balance, native - 1 ether);
        assertEq(tokenA.balanceOf(bob), tokens + got);

        native = bob.balance;
        uint256 back = router.swapExactInput(got, 0, path(a, w), bob, block.timestamp, true);
        assertEq(bob.balance, native + back);
        assertLt(back, 1 ether);

        native = bob.balance;
        uint256 spent = router.swapExactOutput{value: 5 ether}(1e18, 5 ether, path(w, a), bob, block.timestamp, false);
        assertEq(bob.balance, native - spent);
        assertLt(spent, 5 ether);

        native = bob.balance;
        router.swapExactOutput(0.5 ether, 100e18, path(a, w), bob, block.timestamp, true);
        assertGe(bob.balance, native + 0.5 ether);
        vm.stopPrank();
        assertRouterEmpty();
    }

    function test_nativePaymentMistakesRevert() public {
        _addNative(alice, 1_000e18, 100 ether);
        vm.startPrank(bob);
        vm.expectRevert(SwapentaRouter.InvalidNativePayment.selector);
        router.swapExactInput{value: 1 ether}(2 ether, 0, path(w, a), bob, block.timestamp, false);
        vm.expectRevert(SwapentaRouter.InvalidNativePayment.selector);
        router.swapExactOutput{value: 1 ether}(1e18, 2 ether, path(w, a), bob, block.timestamp, false);
        vm.expectRevert(SwapentaRouter.InvalidNativePayment.selector);
        router.swapExactInput{value: 1 ether}(1 ether, 0, path(a, w), bob, block.timestamp, false);
        (bool sent,) = address(router).call{value: 1 ether}("");
        assertFalse(sent);
    }

    // --- Unusual tokens ---

    function test_feeOnTransferTokenSwapsWithMeasuredMinimum() public {
        FeeToken fee = new FeeToken();
        fund(fee, alice);
        fund(fee, bob);
        add(alice, address(fee), b, 1_000e18, 1_000e18);
        uint256 beforeB = tokenB.balanceOf(bob);
        uint256 out = sell(bob, address(fee), b, 10e18);
        assertEq(tokenB.balanceOf(bob) - beforeB, out);

        uint256 naive = router.getAmountsOut(10e18, path(b, address(fee)))[1];
        vm.prank(bob);
        vm.expectPartialRevert(SwapentaRouter.InsufficientOutput.selector);
        router.swapExactInput(10e18, naive, path(b, address(fee)), bob, block.timestamp, false);
        assertSolvent(pairOf(address(fee), b));
    }

    function test_tokenWithoutReturnValueWorks() public {
        NoReturnToken odd = new NoReturnToken();
        odd.mint(alice, 1e24);
        vm.startPrank(alice);
        odd.approve(address(router), type(uint256).max);
        (,, uint256 lp) = router.addLiquidity(address(odd), b, 1_000e18, 1_000e18, 0, 0, alice, block.timestamp);
        router.swapExactInput(1e18, 0, path(address(odd), b), alice, block.timestamp, false);
        pairOf(address(odd), b).approve(address(router), lp);
        router.removeLiquidity(address(odd), b, lp, 0, 0, alice, block.timestamp, false);
        vm.stopPrank();
    }

    function test_sixDecimalTokenKeepsFairPrice() public {
        MockToken usd = new MockToken("USD", 6);
        fund(usd, alice);
        fund(usd, bob);
        add(alice, address(usd), a, 1_000_000e6, 1_000_000e18);
        uint256 out = sell(bob, address(usd), a, 100e6);
        assertApproxEqRel(out, 99.69e18, 0.001e18);
    }

    function test_wrongTokenBalanceOverflowRevertsCleanly() public {
        vm.prank(alice);
        vm.expectRevert();
        router.addLiquidity(a, b, uint256(type(uint112).max) + 1, 1e18, 0, 0, alice, block.timestamp);
    }

    function test_impossibleQuotesRevert() public {
        factory.createPair(a, b);
        vm.expectRevert(SwapentaMath.InsufficientLiquidity.selector);
        router.getAmountsOut(1, path(a, b));
        vm.expectRevert(SwapentaMath.InsufficientLiquidity.selector);
        router.getAmountsIn(1, path(a, b));
        add(alice, a, b, 1e18, 1e18);
        vm.expectRevert(SwapentaMath.InsufficientInput.selector);
        router.getAmountsOut(0, path(a, b));
        vm.expectRevert(SwapentaMath.InsufficientOutput.selector);
        router.getAmountsIn(0, path(a, b));
        vm.expectRevert(SwapentaMath.InsufficientLiquidity.selector);
        router.getAmountsIn(1e18, path(a, b));
    }

    function test_unwrapNeedsAWqmsPool() public {
        vm.prank(alice);
        vm.expectRevert(SwapentaRouter.InvalidPath.selector);
        router.removeLiquidity(a, b, 1, 0, 0, alice, block.timestamp, true);
    }
}
