// SPDX-License-Identifier: MIT
pragma solidity 0.8.30;

import {ReentrancyGuard} from "@openzeppelin/contracts/utils/ReentrancyGuard.sol";
import {Base} from "./Base.sol";
import {SwapentaPair} from "../src/SwapentaPair.sol";
import {SwapentaRouter} from "../src/SwapentaRouter.sol";
import {SwapentaMath} from "../src/libraries/SwapentaMath.sol";
import {HookToken} from "./mocks/Tokens.sol";

contract AttacksTest is Base {
    HookToken private hook;
    SwapentaPair private hookPair;

    function setUp() public override {
        super.setUp();
        hook = new HookToken();
        fund(hook, alice);
        fund(hook, attacker);
        add(alice, address(hook), address(tokenB), 1_000e18, 1_000e18);
        hookPair = pairOf(address(hook), address(tokenB));
    }

    function _expectGuarded() private view {
        assertTrue(hook.attempted(), "attack never ran");
        assertFalse(hook.succeeded(), "reentrancy got through");
        assertEq(bytes4(hook.result()), ReentrancyGuard.ReentrancyGuardReentrantCall.selector);
    }

    function test_pairRejectsEveryReentrantCall() public {
        bytes[4] memory calls = [
            abi.encodeCall(SwapentaPair.swap, (address(tokenB), attacker)),
            abi.encodeCall(SwapentaPair.mint, (attacker)),
            abi.encodeCall(SwapentaPair.burn, (attacker)),
            abi.encodeCall(SwapentaPair.collectProtocolFee, (address(tokenB)))
        ];
        for (uint256 i; i < calls.length; ++i) {
            // Pay the pair directly so that the hook fires on the pair's own outgoing transfer.
            vm.startPrank(attacker);
            tokenB.transfer(address(hookPair), 10e18);
            hook.arm(address(hookPair), calls[i]);
            hookPair.swap(address(tokenB), attacker);
            vm.stopPrank();
            _expectGuarded();
            hook.arm(address(0), "");
        }
        assertSolvent(hookPair);
    }

    function test_burnRejectsReentrancyBetweenItsTwoTransfers() public {
        vm.startPrank(alice);
        hookPair.transfer(address(hookPair), 100e18);
        hook.arm(address(hookPair), abi.encodeCall(SwapentaPair.swap, (address(tokenB), attacker)));
        hookPair.burn(alice);
        vm.stopPrank();
        _expectGuarded();
        assertSolvent(hookPair);
    }

    function test_routerRejectsReentrancy() public {
        hook.arm(
            address(router),
            abi.encodeCall(
                SwapentaRouter.swapExactInput,
                (1, 0, path(address(tokenB), address(hook)), attacker, block.timestamp, false)
            )
        );
        sell(attacker, address(tokenB), address(hook), 1e18);
        _expectGuarded();
    }

    /// Reserves seen from inside a token callback are already final, so read-only reentrancy shows no stale price.
    function test_reservesAreUpdatedBeforeTokensLeave() public {
        hook.arm(address(hookPair), abi.encodeCall(SwapentaPair.getReserves, ()));
        vm.startPrank(attacker);
        tokenB.transfer(address(hookPair), 10e18);
        // Re-arm: the hook must fire on the outgoing transfer.
        hookPair.swap(address(tokenB), attacker);
        vm.stopPrank();
        assertTrue(hook.succeeded());
        (uint256 seen0, uint256 seen1) = abi.decode(hook.result(), (uint256, uint256));
        (uint256 now0, uint256 now1) = hookPair.getReserves();
        assertEq(seen0, now0);
        assertEq(seen1, now1);
    }

    /// Classic share-price inflation: tiny first deposit, then a donation, then a victim deposits.
    function testFuzz_firstDepositInflationDoesNotPay(uint256 donation, uint256 victim) public {
        donation = bound(donation, 1e6, 1e24);
        victim = bound(victim, 1e12, 1e24);
        (uint256 startA, uint256 startB) = (tokenA.balanceOf(attacker), tokenB.balanceOf(attacker));
        uint256 lp = add(attacker, address(tokenA), address(tokenB), 1_001, 1_001);
        assertEq(lp, 1);
        SwapentaPair pair = pairOf(address(tokenA), address(tokenB));
        vm.startPrank(attacker);
        tokenA.transfer(address(pair), donation);
        tokenB.transfer(address(pair), donation);
        pair.mint(pair.LOCKED_SHARES());
        vm.stopPrank();

        vm.prank(bob);
        try router.addLiquidity(address(tokenA), address(tokenB), victim, victim, 0, 0, bob, block.timestamp) {}
            catch {}

        uint256 shares = pair.balanceOf(attacker);
        vm.startPrank(attacker);
        pair.transfer(address(pair), shares);
        try pair.burn(attacker) {} catch {}
        vm.stopPrank();
        assertLe(tokenA.balanceOf(attacker), startA);
        assertLe(tokenB.balanceOf(attacker), startB);
    }

    function testFuzz_roundTripNeverProfits(uint256 amount) public {
        add(alice, address(tokenA), address(tokenB), 1_000e18, 333e18);
        amount = bound(amount, 1e4, 1e24);
        uint256 out = sell(attacker, address(tokenA), address(tokenB), amount);
        uint256 back = sell(attacker, address(tokenB), address(tokenA), out);
        assertLt(back, amount);
    }

    /// Splitting a trade into dust to dodge fees must not beat a single trade.
    function test_splittingTradesDoesNotBeatOneTrade() public {
        add(alice, address(tokenA), address(tokenB), 1e9, 1e9);
        uint256 whole = router.getAmountsOut(1_000_000, path(address(tokenA), address(tokenB)))[1];
        uint256 parts;
        for (uint256 i; i < 500; ++i) {
            parts += sell(attacker, address(tokenA), address(tokenB), 2_000);
        }
        assertLe(parts, whole);
    }

    function test_directPairMisuseReverts() public {
        vm.startPrank(attacker);
        vm.expectRevert(SwapentaMath.InsufficientInput.selector);
        hookPair.swap(address(tokenB), attacker);
        vm.expectRevert(SwapentaPair.InsufficientLiquidityMinted.selector);
        hookPair.mint(attacker);
        vm.expectRevert(SwapentaPair.InsufficientLiquidityBurned.selector);
        hookPair.burn(attacker);
        vm.expectRevert(SwapentaPair.InvalidToken.selector);
        hookPair.swap(address(tokenA), attacker);
        vm.expectRevert(SwapentaPair.InvalidRecipient.selector);
        hookPair.swap(address(tokenB), address(hookPair));
        vm.expectRevert(SwapentaPair.InvalidRecipient.selector);
        hookPair.burn(address(hookPair));
        tokenB.transfer(address(hookPair), 1);
        vm.expectRevert(SwapentaMath.InsufficientOutput.selector);
        hookPair.swap(address(tokenB), attacker);
    }

    /// Fees waiting in the pair cannot be taken out as if they were a new deposit.
    function test_accruedFeesCannotBeSwappedOrMintedAway() public {
        add(alice, address(tokenA), address(tokenB), 1_000e18, 1_000e18);
        sell(bob, address(tokenA), address(tokenB), 500e18);
        SwapentaPair pair = pairOf(address(tokenA), address(tokenB));
        vm.startPrank(attacker);
        vm.expectRevert(SwapentaMath.InsufficientInput.selector);
        pair.swap(address(tokenA), attacker);
        vm.expectRevert(SwapentaPair.InsufficientLiquidityMinted.selector);
        pair.mint(attacker);
    }

    function test_routerCannotSpendAnotherUsersAllowance() public {
        add(alice, address(tokenA), address(tokenB), 1_000e18, 1_000e18);
        address poor = makeAddr("poor");
        uint256 before = tokenA.balanceOf(alice);
        vm.prank(poor);
        vm.expectRevert();
        router.swapExactInput(1e18, 0, path(address(tokenA), address(tokenB)), poor, block.timestamp, false);
        assertEq(tokenA.balanceOf(alice), before);
    }

    function test_firstDepositMustExceedLockedShares() public {
        vm.prank(alice);
        vm.expectRevert(SwapentaPair.InsufficientLiquidityMinted.selector);
        router.addLiquidity(address(tokenA), address(tokenB), 1_000, 1_000, 0, 0, alice, block.timestamp);
    }

    /// Flooding a pool with an absurd amount of a token may stop sales of it, but providers can still leave.
    function test_withdrawalsSurviveBalanceFlooding() public {
        uint256 lp = add(alice, address(tokenA), address(tokenB), 1_000e18, 1_000e18);
        SwapentaPair pair = pairOf(address(tokenA), address(tokenB));
        tokenA.mint(address(pair), uint256(type(uint112).max) * 2);
        vm.prank(bob);
        vm.expectRevert();
        router.swapExactInput(1e18, 0, path(address(tokenA), address(tokenB)), bob, block.timestamp, false);
        vm.startPrank(alice);
        pair.approve(address(router), lp);
        router.removeLiquidity(address(tokenA), address(tokenB), lp, 999e18, 999e18, alice, block.timestamp, false);
        vm.stopPrank();
    }
}
