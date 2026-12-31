// SPDX-License-Identifier: MIT
pragma solidity 0.8.30;

import {Test} from "forge-std/Test.sol";
import {CurveBase} from "./Curve.t.sol";
import {SwapentaPair} from "../src/SwapentaPair.sol";
import {SwapentaRouter} from "../src/SwapentaRouter.sol";
import {SwapentaFactory} from "../src/SwapentaFactory.sol";
import {ISwapentaFactory} from "../src/interfaces/ISwapentaFactory.sol";
import {IWQMS} from "../src/interfaces/IWQMS.sol";
import {IPriceSource} from "../src/launch/IPriceSource.sol";
import {TestReferencePrice} from "../src/launch/TestReferencePrice.sol";
import {LaunchToken} from "../src/launch/LaunchToken.sol";
import {SwapentaCurve} from "../src/launch/SwapentaCurve.sol";

/// Calls every public function around a token with any sender, any address and any amount, zero included.
contract Hostile is Test {
    SwapentaCurve private immutable curve;
    SwapentaRouter private immutable router;
    SwapentaFactory private immutable factory;
    IWQMS private immutable wqms;
    LaunchToken private immutable token;
    SwapentaPair private immutable pool;
    uint256 private immutable U;
    address[3] private users;
    address[9] private places;
    uint256 public worked;

    constructor(SwapentaCurve c, SwapentaRouter r, SwapentaFactory f, address t, address[3] memory u, uint256 unit) {
        (curve, router, factory, wqms, token, U) = (c, r, f, c.wqms(), LaunchToken(t), unit);
        pool = SwapentaPair(f.getPair(t, address(c.wqms())));
        users = u;
        places = [
            u[0],
            u[1],
            u[2],
            address(c),
            address(pool),
            t,
            address(r),
            address(f),
            0x000000000000000000000000000000000000dEaD
        ];
    }

    function _amount(uint256 seed) private pure returns (uint256) {
        if (seed % 4 == 0) return 0; // zero is what careful code forgets
        if (seed % 4 == 1) return seed % 1_000;
        return seed % 1e27;
    }

    function transfer(uint256 who, uint256 to, uint256 amount) external {
        vm.prank(users[who % 3]);
        try token.transfer(places[to % 9], _amount(amount)) {
            ++worked;
        } catch {}
    }

    function transferFrom(uint256 who, uint256 from, uint256 to, uint256 amount) external {
        vm.prank(users[who % 3]);
        try token.transferFrom(places[from % 9], places[to % 9], _amount(amount)) {
            ++worked;
        } catch {}
    }

    function approve(uint256 who, uint256 to) external {
        vm.prank(users[who % 3]);
        token.approve(places[to % 9 == 8 ? 0 : to % 9], type(uint256).max);
    }

    function giveQms(uint256 who, uint256 amount) external {
        amount = bound(amount, 0, 50 * U);
        vm.startPrank(users[who % 3]);
        wqms.deposit{value: amount}();
        wqms.transfer(address(pool), amount);
        vm.stopPrank();
    }

    function mint(uint256 who) external {
        vm.prank(users[who % 3]);
        try pool.mint(users[who % 3]) {
            ++worked;
        } catch {}
    }

    function burn(uint256 who, uint256 to, uint256 share) external {
        address user = users[who % 3];
        uint256 amount = (pool.balanceOf(user) * bound(share, 0, 100)) / 100;
        vm.startPrank(user);
        pool.transfer(address(pool), amount);
        try pool.burn(places[to % 9]) {
            ++worked;
        } catch {}
        vm.stopPrank();
    }

    function swap(uint256 who, bool sellQms, uint256 to) external {
        vm.prank(users[who % 3]);
        try pool.swap(sellQms ? address(wqms) : address(token), places[to % 9]) {
            ++worked;
        } catch {}
    }

    function poolFee(bool ofToken) external {
        pool.collectProtocolFee(ofToken ? address(token) : address(wqms));
    }

    function addLiquidity(uint256 who, uint256 tokens, uint256 qms) external {
        address user = users[who % 3];
        tokens = bound(tokens, 0, token.balanceOf(user));
        qms = bound(qms, 1, 100 * U);
        vm.startPrank(user);
        token.approve(address(router), tokens);
        try router.addLiquidity{value: qms}(address(token), address(wqms), tokens, qms, 0, 0, user, block.timestamp) {
            ++worked;
        } catch {}
        vm.stopPrank();
    }

    function buy(uint256 who, uint256 amount) external {
        vm.prank(users[who % 3]);
        try curve.buy{value: bound(amount, 0, 8_000 * U)}(address(token), 0, block.timestamp) {
            ++worked;
        } catch {}
    }

    function sell(uint256 who, uint256 amount) external {
        vm.prank(users[who % 3]);
        try curve.sell(address(token), _amount(amount), 0, block.timestamp) {
            ++worked;
        } catch {}
    }

    function collect() external {
        curve.collectFees();
    }
}

abstract contract HostileTests is CurveBase {
    Hostile internal hostile;

    function setUp() public virtual override {
        super.setUp();
        hostile = new Hostile(curve, router, factory, token, [alice, bob, attacker], U);
        targetContract(address(hostile));
        buy(alice, 500 * U);
        buy(bob, 500 * U);
        buy(attacker, 500 * U);
    }

    /// Whatever anyone does, the pool stays empty until the curve moves the token, and the curve's shares stay locked.
    function invariant_thePoolBelongsToTheCurveUntilItMoves() public view {
        if (movedOf(token)) {
            assertTrue(LaunchToken(token).poolOpen());
            // the locked shares are those of the goal and 200 million tokens, or more after gifts
            assertGe(pool.balanceOf(LOCKED), (sqrtOf(GOAL - GOAL / 1e6, 200_000_000e18) * 999_999) / 1_000_000);
        } else {
            assertFalse(LaunchToken(token).poolOpen());
            assertEq(pool.totalSupply(), 0);
            assertEq(held(address(pool)), 0);
            assertEq(held(address(curve)), 1e27 - soldOf(token));
        }
        assertEq(held(token), 0);
        assertEq(address(curve).balance, reserveOf(token) + curve.fees());
    }

    /// At any moment before the move, every token out there can be sold back, and the reserve covers all of it.
    function invariant_everyoneCouldLeaveNow() public view {
        if (movedOf(token)) return;
        uint256 outside = soldOf(token);
        if (outside == 0) return;
        (,, uint256 goal, uint256 reserve,) = curve.curves(token);
        uint256 x = (goal + 2) / 3 + reserve;
        uint256 y = curve.VIRTUAL_TOKENS() - outside;
        uint256 all = (x * outside) / (y + outside);
        assertLe(all, reserve);
        assertLt(reserve - all, 10_000); // rounding, in the smallest unit
        assertGe(address(curve).balance, all);
    }

    function sqrtOf(uint256 a, uint256 b) internal pure returns (uint256 r) {
        uint256 v = a * b;
        r = v;
        uint256 n = (v + 1) / 2;
        while (n < r) {
            r = n;
            n = (v / n + n) / 2;
        }
    }

    // Single cases

    function test_nobodyOpensThePoolInTheNameOfAnother() public {
        address[5] memory from = [address(curve), address(pool), alice, treasury, address(router)];
        address[4] memory who = [attacker, alice, treasury, address(pool)];
        for (uint256 i; i < from.length; ++i) {
            for (uint256 j; j < who.length; ++j) {
                vm.prank(who[j]);
                vm.expectRevert(LaunchToken.PoolNotOpenYet.selector);
                LaunchToken(token).transferFrom(from[i], address(pool), 0);
            }
        }
        assertFalse(LaunchToken(token).poolOpen());
        buy(bob, 40_000 * U);
        assertEq(pool.balanceOf(LOCKED), pool.totalSupply());
    }

    /// The second line of defence, tested with the first one switched off.
    function test_theMoveStopsIfThePoolWereNotEmpty() public {
        vm.store(token, bytes32(uint256(5)), bytes32(uint256(1)));
        assertTrue(LaunchToken(token).poolOpen());
        uint256 has = held(attacker);
        vm.startPrank(attacker);
        LaunchToken(token).approve(address(router), has);
        router.addLiquidity{value: U}(token, address(wqms), has, U, 0, 0, attacker, block.timestamp);
        vm.stopPrank();
        vm.prank(bob);
        vm.expectRevert(SwapentaCurve.PoolNotEmpty.selector);
        curve.buy{value: 40_000 * U}(token, 0, block.timestamp);
        assertFalse(movedOf(token));
        assertGt(sell(alice, held(alice)), 0); // and everyone can still leave
        assertGt(sell(bob, held(bob)), 0);
    }

    function test_tokensCannotBeLostByMistake() public {
        address[2] memory places = [token, address(curve)];
        for (uint256 round; round < 2; ++round) {
            for (uint256 i; i < 2; ++i) {
                vm.prank(bob);
                vm.expectRevert(LaunchToken.WouldBeLost.selector);
                LaunchToken(token).transfer(places[i], 1e18);
            }
            if (round == 0) buy(attacker, 40_000 * U); // the same after the move
        }
    }

    /// Nobody can move or redeem the locked shares, whatever they call.
    function test_theLockedSharesNeverMove() public {
        buy(bob, 40_000 * U);
        uint256 locked = pool.balanceOf(LOCKED);
        address[5] memory who = [alice, attacker, treasury, address(curve), address(factory)];
        for (uint256 i; i < who.length; ++i) {
            vm.startPrank(who[i]);
            vm.expectRevert();
            pool.transferFrom(LOCKED, who[i], 1);
            vm.expectRevert();
            pool.permit(LOCKED, who[i], 1, block.timestamp, 27, bytes32(uint256(1)), bytes32(uint256(1)));
            vm.expectRevert(SwapentaPair.InsufficientLiquidityBurned.selector);
            pool.burn(who[i]);
            vm.stopPrank();
        }
        assertEq(pool.balanceOf(LOCKED), locked);
    }

    /// The whole move happens or none of it does.
    function test_aMoveThatFailsChangesNothing() public {
        uint256 reserve = reserveOf(token);
        uint256 sold = soldOf(token);
        uint256 fees = curve.fees();
        address[3] memory parts = [address(wqms), address(pool), address(factory)];
        bytes4[3] memory calls = [IWQMS.deposit.selector, SwapentaPair.mint.selector, ISwapentaFactory.getPair.selector];
        for (uint256 i; i < 3; ++i) {
            vm.mockCallRevert(parts[i], abi.encodeWithSelector(calls[i]), "broken");
            vm.prank(bob);
            vm.expectRevert();
            curve.buy{value: 40_000 * U}(token, 0, block.timestamp);
            vm.clearMockedCalls();
            assertFalse(movedOf(token));
            assertEq(reserveOf(token), reserve);
            assertEq(soldOf(token), sold);
            assertEq(curve.fees(), fees);
            assertFalse(LaunchToken(token).poolOpen());
        }
        buy(bob, 40_000 * U);
        assertTrue(movedOf(token));
    }

    /// Exactly the missing amount, one unit less, and one unit more.
    function test_theEdgeOfTheGoal() public {
        uint256 missing = GOAL - reserveOf(token);
        uint256 exact = (missing * 10_000 + 9_969) / 9_970;
        for (uint256 i; i < 3; ++i) {
            uint256 snap = vm.snapshotState();
            uint256 value = exact + i - 1;
            uint256 before = bob.balance;
            buy(bob, value);
            assertTrue(movedOf(token));
            assertLe(before - bob.balance, exact);
            (uint256 qms, uint256 tokens) = poolState();
            assertApproxEqAbs(qms, GOAL, 2);
            assertGe(tokens, 200_000_000e18);
            assertLe(1e27 - tokens, 800_000_000e18);
            assertEq(address(curve).balance, curve.fees());
            vm.revertToState(snap);
        }
    }

    function test_absurdAmountsNeverPass() public {
        vm.startPrank(attacker);
        LaunchToken(token).approve(address(curve), type(uint256).max);
        uint256 has = held(attacker);
        uint256[4] memory big = [has + 1, 1e27, uint256(type(uint128).max) + 1 + has, type(uint256).max / 1e30];
        for (uint256 i; i < 4; ++i) {
            vm.expectRevert();
            curve.sell(token, big[i], 0, block.timestamp);
        }
        vm.expectRevert();
        curve.buy{value: 1 * U}(token, type(uint256).max, block.timestamp);
        vm.stopPrank();
        assertEq(held(attacker), has);
    }

    /// Whoever holds almost everything cannot profit from a gift to the pool that lifts its opening price.
    function test_aGiftToThePoolNeverPays() public {
        uint256 snap = vm.snapshotState();
        uint256[2] memory left;
        for (uint256 i; i < 2; ++i) {
            buy(attacker, 17_000 * U);
            if (i == 1) {
                vm.startPrank(attacker);
                wqms.deposit{value: 5_000 * U}();
                wqms.transfer(address(pool), 5_000 * U);
                vm.stopPrank();
            }
            buy(attacker, 40_000 * U);
            poolSell(attacker, held(attacker));
            left[i] = attacker.balance;
            vm.revertToState(snap);
        }
        assertLt(left[1], left[0]);
    }

    /// Rounding always favours the contract, by at most one unit, so it can never owe more than it holds.
    function test_roundingFavoursTheContract() public {
        for (uint256 i = 1; i < 60; ++i) {
            (,, uint256 goal, uint256 reserve, uint256 sold) = curve.curves(token);
            uint256 x = (goal + 2) / 3 + reserve;
            uint256 y = curve.VIRTUAL_TOKENS() - sold;
            uint256 amount = i * 1e15 + i;
            uint256 gross = (x * amount) / (y + amount);
            uint256 fees = curve.fees();
            uint256 got = sell(alice, amount);
            uint256 fee = curve.fees() - fees;
            assertGe(fee * 10_000, gross * 30);
            assertLt(fee * 10_000, gross * 30 + 10_000);
            assertEq(got + fee, gross);
        }
    }

    function test_theContractRefusesWrongSettings() public {
        vm.expectRevert(SwapentaCurve.InvalidSetting.selector);
        new SwapentaCurve(ISwapentaFactory(address(0)), IWQMS(address(wqms)), feed, 1e22);
        vm.expectRevert(SwapentaCurve.InvalidSetting.selector);
        new SwapentaCurve(ISwapentaFactory(address(factory)), IWQMS(alice), feed, 1e22);
        vm.expectRevert(SwapentaCurve.BadPrice.selector);
        new SwapentaCurve(ISwapentaFactory(address(factory)), IWQMS(address(wqms)), feed, 0);
        vm.expectRevert();
        new SwapentaCurve(ISwapentaFactory(address(factory)), IWQMS(address(wqms)), IPriceSource(alice), 1e22);
    }
}

/// 10,000 dollars at 0.50: 20,000 QMS.
contract HostileTest is HostileTests {}

/// 10,000 dollars at a made-up 500: 20 QMS.
contract HostileTestnetTest is HostileTests {
    function setUp() public override {
        vm.chainId(19480);
        super.setUp();
    }

    function setting() internal override returns (uint256, IPriceSource) {
        return (10_000e18, new TestReferencePrice(500e18));
    }

    function test_theApprovedPriceNeedsTwentyThousandQms() public {
        SwapentaCurve c = new SwapentaCurve(
            ISwapentaFactory(address(factory)), IWQMS(address(wqms)), new TestReferencePrice(0.5e18), 10_000e18
        );
        assertEq(c.currentGoal(), 20_000 ether);
        assertEq(curve.currentGoal(), 20 ether);
    }
}
