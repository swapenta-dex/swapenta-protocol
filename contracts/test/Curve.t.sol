// SPDX-License-Identifier: MIT
pragma solidity 0.8.30;

import {Test} from "forge-std/Test.sol";
import {Base} from "./Base.sol";
import {SwapentaFactory} from "../src/SwapentaFactory.sol";
import {SwapentaPair} from "../src/SwapentaPair.sol";
import {SwapentaRouter} from "../src/SwapentaRouter.sol";
import {ISwapentaFactory} from "../src/interfaces/ISwapentaFactory.sol";
import {IWQMS} from "../src/interfaces/IWQMS.sol";
import {IPriceSource} from "../src/launch/IPriceSource.sol";
import {TestReferencePrice} from "../src/launch/TestReferencePrice.sol";
import {LaunchToken} from "../src/launch/LaunchToken.sol";
import {SwapentaCurve} from "../src/launch/SwapentaCurve.sol";

contract Price is IPriceSource {
    uint256 public usd = 0.5e18;
    uint256 public updatedAt = block.timestamp;

    function set(uint256 usd_, uint256 updatedAt_) external {
        (usd, updatedAt) = (usd_, updatedAt_);
    }

    function usdPerQms() external view returns (uint256, uint256) {
        return (usd, updatedAt);
    }
}

abstract contract CurveBase is Base {
    /// The goal is always 10,000 dollars. The tests run at a price of 0.50, which makes it 20,000 QMS, and at a made-up
    /// price of 500, which makes it 20 QMS, small enough for the faucet.
    uint256 internal GOAL;
    /// One 20,000th of the goal.
    uint256 internal U;
    IPriceSource internal feed;
    address internal constant LOCKED = 0x000000000000000000000000000000000000dEaD;
    SwapentaCurve internal curve;
    Price internal source;
    address internal token;
    SwapentaPair internal pool;

    function setUp() public virtual override {
        super.setUp();
        source = new Price();
        (uint256 goalUsd, IPriceSource price) = setting();
        feed = price;
        (uint256 usd,) = price.usdPerQms();
        GOAL = (goalUsd * 1e18) / usd;
        U = GOAL / 20_000;
        curve = new SwapentaCurve(ISwapentaFactory(address(factory)), IWQMS(address(wqms)), price, goalUsd);
        token = launch(alice, "Moon Coin");
        pool = pairOf(token, address(wqms));
    }

    function setting() internal virtual returns (uint256 goalUsd, IPriceSource price) {
        return (10_000e18, source);
    }

    function launch(address user, string memory name) internal returns (address made) {
        bytes32 code = curve.initCodeHash(name, "MOON");
        uint96 nonce;
        while (uint16(uint160(made = addressFor(user, nonce, code))) != 0x5555) ++nonce;
        vm.prank(user);
        assertEq(curve.create(name, "MOON", nonce), made);
    }

    /// Plain hashing in scratch memory, since a search takes tens of thousands of tries.
    function addressFor(address user, uint96 nonce, bytes32 code) internal view returns (address made) {
        address maker = address(curve);
        bytes32 salt = bytes32((uint256(uint160(user)) << 96) | nonce);
        assembly ("memory-safe") {
            let p := mload(0x40)
            mstore(p, or(shl(248, 0xff), shl(88, maker)))
            mstore(add(p, 21), salt)
            mstore(add(p, 53), code)
            made := and(keccak256(p, 85), 0xffffffffffffffffffffffffffffffffffffffff)
        }
    }

    function buy(address user, uint256 qms) internal returns (uint256) {
        vm.prank(user);
        return curve.buy{value: qms}(token, 0, block.timestamp);
    }

    function sell(address user, uint256 tokens) internal returns (uint256 got) {
        vm.startPrank(user);
        LaunchToken(token).approve(address(curve), tokens);
        got = curve.sell(token, tokens, 0, block.timestamp);
        vm.stopPrank();
    }

    function poolSell(address user, uint256 tokens) internal returns (uint256 got) {
        address[] memory p = new address[](2);
        (p[0], p[1]) = (token, address(wqms));
        uint256 before = user.balance;
        vm.startPrank(user);
        LaunchToken(token).approve(address(router), tokens);
        router.swapExactInput(tokens, 0, p, user, block.timestamp, true);
        vm.stopPrank();
        return user.balance - before;
    }

    function reserveOf(address t) internal view returns (uint256 reserve) {
        (,,, reserve,) = curve.curves(t);
    }

    function soldOf(address t) internal view returns (uint256 sold) {
        (,,,, sold) = curve.curves(t);
    }

    function movedOf(address t) internal view returns (bool moved) {
        (, moved,,,) = curve.curves(t);
    }

    function poolState() internal view returns (uint256 qms, uint256 tokens) {
        (uint256 r0, uint256 r1) = pool.getReserves();
        return pool.token0() == token ? (r1, r0) : (r0, r1);
    }

    function held(address user) internal view returns (uint256) {
        return LaunchToken(token).balanceOf(user);
    }
}

/// Tries to trade again while the curve is paying it.
contract Reenter {
    SwapentaCurve private immutable curve;
    address private immutable token;
    uint256 private immutable U;
    uint256 public worked;
    uint256 public tried;

    constructor(SwapentaCurve c, address t, uint256 unit) payable {
        (curve, token, U) = (c, t, unit);
    }

    function go() external {
        uint256 got = curve.buy{value: 10 * U}(token, 0, block.timestamp);
        LaunchToken(token).approve(address(curve), type(uint256).max);
        curve.sell(token, got / 2, 0, block.timestamp);
    }

    /// Sends more than is missing, so the refund arrives after the move.
    function finish(uint256 value) external {
        curve.buy{value: value}(token, 0, block.timestamp);
    }

    receive() external payable {
        ++tried;
        try curve.sell(token, 1e18, 0, block.timestamp) {
            ++worked;
        } catch {}
        try curve.buy{value: 1 * U}(token, 0, block.timestamp) {
            ++worked;
        } catch {}
        try curve.collectFees() {
            ++worked;
        } catch {}
    }
}

/// Buys the whole curve and sells into the new pool in one transaction, as with borrowed money.
contract Rusher {
    function run(SwapentaCurve curve, SwapentaRouter router, address token, address wqms) external payable {
        curve.buy{value: msg.value}(token, 0, block.timestamp);
        uint256 all = LaunchToken(token).balanceOf(address(this));
        LaunchToken(token).approve(address(router), all);
        address[] memory p = new address[](2);
        (p[0], p[1]) = (token, wqms);
        router.swapExactInput(all, 0, p, address(this), block.timestamp, true);
    }

    receive() external payable {}
}

contract BrokenTreasury {
    function accept(SwapentaFactory factory) external {
        factory.acceptTreasury();
    }
}

contract HostileTreasury {
    SwapentaCurve private immutable curve;
    address private immutable token;
    uint256 public worked;

    constructor(SwapentaCurve c, address t) {
        (curve, token) = (c, t);
    }

    function accept(SwapentaFactory factory) external {
        factory.acceptTreasury();
    }

    receive() external payable {
        try curve.collectFees() {
            ++worked;
        } catch {}
        try curve.buy{value: msg.value}(token, 0, block.timestamp) {
            ++worked;
        } catch {}
    }
}

contract NoReceive {
    function buy(SwapentaCurve curve, address token) external payable {
        curve.buy{value: msg.value}(token, 0, block.timestamp);
    }
}

abstract contract CurveTests is CurveBase {
    // Start

    function test_startsWithEverythingOnTheCurve() public view {
        assertEq(LaunchToken(token).totalSupply(), 1e27);
        assertEq(held(address(curve)), 1e27);
        assertEq(held(alice), 0);
        assertEq(held(treasury), 0);
        (address creator, bool moved, uint256 goal, uint256 reserve, uint256 sold) = curve.curves(token);
        assertEq(creator, alice);
        assertFalse(moved);
        assertEq(goal, GOAL);
        assertEq(reserve + sold, 0);
        // 6,666.67 QMS for 1,066.67 million tokens
        assertApproxEqRel(curve.price(token), (6.25e12 * U) / 1e18, 1e13);
        assertEq(pool.totalSupply(), 0);
    }

    function test_buyingRaisesAndSellingLowersThePriceAlongOneLine() public {
        uint256 p0 = curve.price(token);
        uint256 got = buy(bob, 1_000 * U);
        uint256 p1 = curve.price(token);
        assertGt(p1, p0);
        sell(bob, got / 2);
        uint256 p2 = curve.price(token);
        assertLt(p2, p1);
        assertGt(p2, p0);
        sell(bob, held(bob));
        assertApproxEqRel(curve.price(token), p0, 1e6); // back to the start
        assertEq(soldOf(token), 0);
    }

    function test_theCreatorPaysLikeEveryone() public {
        uint256 snap = vm.snapshotState();
        uint256 forCreator = buy(alice, 100 * U);
        vm.revertToState(snap);
        assertEq(buy(bob, 100 * U), forCreator);
    }

    // The goal

    function test_theGoalCountsMoneyThatIsStillThere() public {
        buy(bob, 10_000 * U);
        uint256 full = reserveOf(token);
        assertEq(full, 9_970 * U); // without the 0.30% fee
        sell(bob, held(bob));
        assertLt(reserveOf(token), 100); // units, not QMS
        // trading back and forth costs fees and brings the goal no closer
        for (uint256 i; i < 20; ++i) {
            buy(bob, 10_000 * U);
            sell(bob, held(bob));
        }
        assertFalse(movedOf(token));
        assertLt(reserveOf(token), 1_000);
    }

    function test_theLastPurchasePaysOnlyWhatIsMissingAndMovesTheToken() public {
        buy(bob, 15_000 * U);
        uint256 missing = GOAL - reserveOf(token);
        uint256 before = attacker.balance;
        uint256 got = buy(attacker, 50_000 * U);
        uint256 paid = before - attacker.balance;
        assertApproxEqAbs(paid, (missing * 10_000) / 9_970, 2);

        assertTrue(movedOf(token));
        (uint256 qms, uint256 tokens) = poolState();
        assertEq(qms, GOAL);
        assertEq(tokens, 1e27 - held(bob) - got);
        assertApproxEqRel(tokens, 200_000_000e18, 1e9);
        assertEq(held(address(curve)), 0);
        // the pool opens at the curve's last price
        assertApproxEqRel((qms * 1e18) / tokens, (1e14 * U) / 1e18, 1e13);
        // nobody owns the liquidity
        assertEq(pool.balanceOf(LOCKED), pool.totalSupply());
        // only fees remain
        assertEq(address(curve).balance, curve.fees());
    }

    function test_movesOnlyOnceAndTheCurveCloses() public {
        buy(bob, 30_000 * U);
        assertTrue(movedOf(token));
        uint256 shares = pool.totalSupply();
        vm.expectRevert(SwapentaCurve.AlreadyMoved.selector);
        vm.prank(bob);
        curve.buy{value: 1 * U}(token, 0, block.timestamp);
        vm.startPrank(bob);
        LaunchToken(token).approve(address(curve), 1e18);
        vm.expectRevert(SwapentaCurve.AlreadyMoved.selector);
        curve.sell(token, 1e18, 0, block.timestamp);
        vm.stopPrank();
        assertEq(pool.totalSupply(), shares);
        assertGt(poolSell(bob, 1e24), 0); // the pool takes over
    }

    function test_aBuyerThatCannotTakeChangeHarmsNobody() public {
        buy(bob, 15_000 * U);
        NoReceive odd = new NoReceive();
        vm.deal(address(this), 50_000 * U);
        vm.expectRevert();
        odd.buy{value: 50_000 * U}(curve, token);
        assertFalse(movedOf(token));
        buy(attacker, 50_000 * U);
        assertTrue(movedOf(token));
    }

    // Attacks on the move

    function test_nobodyCanOpenOrFillThePoolEarly() public {
        uint256 got = buy(attacker, 100 * U);
        vm.startPrank(attacker);
        vm.expectRevert(abi.encodeWithSelector(SwapentaFactory.PairExists.selector, address(pool)));
        factory.createPair(token, address(wqms));
        vm.expectRevert(LaunchToken.PoolNotOpenYet.selector);
        LaunchToken(token).transfer(address(pool), 1);
        LaunchToken(token).approve(address(router), got);
        vm.expectRevert(LaunchToken.PoolNotOpenYet.selector);
        router.addLiquidity{value: 1 * U}(token, address(wqms), got, 1 * U, 0, 0, attacker, block.timestamp);
        vm.expectRevert(LaunchToken.PoolNotOpenYet.selector);
        LaunchToken(token).transfer(address(pool), 0);
        uint256 beforeGift = vm.snapshotState();
        // QMS alone opens nothing
        wqms.deposit{value: 500 * U}();
        wqms.transfer(address(pool), 500 * U);
        vm.expectRevert(SwapentaPair.InsufficientLiquidityMinted.selector);
        pool.mint(attacker);
        vm.stopPrank();
        assertEq(pool.totalSupply(), 0);

        // and it becomes a gift to all holders: the giver gets back far less than it gave
        buy(bob, 40_000 * U);
        (uint256 qms,) = poolState();
        assertEq(qms, GOAL + 500 * U);
        assertEq(pool.balanceOf(attacker), 0);
        uint256 withGift = poolSell(attacker, got);
        vm.revertToState(beforeGift);
        buy(bob, 40_000 * U);
        uint256 without = poolSell(attacker, got);
        assertLt(withGift - without, 100 * U);
    }

    /// Someone buys until one unit is missing, so that rounding makes every normal purchase fail its limit.
    function test_nobodyCanStallTheMoveWithACrumb() public {
        buy(alice, 19_990 * U);
        uint256 missing = GOAL - reserveOf(token);
        uint256 value = ((missing - 1) * 10_000) / 9_970; // leaves next to nothing
        buy(attacker, value);
        if (!movedOf(token)) {
            uint256 fair = (100 * U * 9_970 / 10_000) * 1e18 / curve.price(token);
            vm.prank(bob);
            curve.buy{value: 100 * U}(token, (fair * 99) / 100, block.timestamp);
        }
        assertTrue(movedOf(token));
    }

    function test_ordinaryTransfersAreNeverLimited() public {
        uint256 got = buy(bob, 100 * U);
        address[4] memory places = [alice, attacker, address(factory), address(0xBEEF)];
        for (uint256 i; i < 4; ++i) {
            vm.prank(bob);
            LaunchToken(token).transfer(places[i], got / 10);
        }
        // other pools are free too
        vm.startPrank(bob);
        LaunchToken(token).approve(address(router), type(uint256).max);
        router.addLiquidity(token, address(tokenA), got / 10, 1e18, 0, 0, bob, block.timestamp);
        vm.stopPrank();
        buy(attacker, 40_000 * U);
        vm.prank(bob);
        LaunchToken(token).transfer(address(pool), 1); // open for good
        assertTrue(LaunchToken(token).poolOpen());
    }

    function test_buyingTheWholeCurveWithBorrowedMoneyLoses() public {
        Rusher r = new Rusher();
        vm.deal(address(r), 0);
        vm.deal(address(this), 21_000 * U);
        r.run{value: 21_000 * U}(curve, router, token, address(wqms));
        emit log_named_decimal_uint("whole curve bought and sold at once, QMS left of 21,000", address(r).balance, 18);
        assertLt(address(r).balance, 21_000 * U);
    }

    function test_buyingBeforeTheMoveAndSellingAfterLoses() public {
        buy(bob, 18_000 * U);
        uint256 before = attacker.balance;
        uint256 got = buy(attacker, 5_000 * U); // reaches the goal
        assertTrue(movedOf(token));
        poolSell(attacker, got);
        assertLt(attacker.balance, before);
    }

    // Attacks on traders

    function test_aSandwichFailsAgainstALimit() public {
        buy(alice, 2_000 * U);
        uint256 snap = vm.snapshotState();
        uint256 fair = buy(bob, 500 * U);
        vm.revertToState(snap);

        uint256 before = attacker.balance;
        uint256 front = buy(attacker, 3_000 * U);
        uint256 limit = (fair * 995) / 1_000;
        vm.prank(bob);
        vm.expectRevert(SwapentaCurve.TooLittle.selector);
        curve.buy{value: 500 * U}(token, limit, block.timestamp);
        sell(attacker, front);
        assertLt(attacker.balance, before); // the attempt costs fees
    }

    function test_aSandwichWorksOnlyWithoutALimit() public {
        buy(alice, 2_000 * U);
        uint256 before = attacker.balance;
        uint256 front = buy(attacker, 3_000 * U);
        buy(bob, 500 * U);
        sell(attacker, front);
        emit log_named_decimal_int(
            "sandwich profit without a limit, QMS", int256(attacker.balance) - int256(before), 18
        );
        assertGt(attacker.balance, before);
    }

    function test_theLimitHoldsForAPurchaseThatIsCutShort() public {
        buy(alice, 19_000 * U);
        uint256 snap = vm.snapshotState();
        uint256 full = buy(bob, 100 * U);
        vm.revertToState(snap);
        buy(attacker, 1_010 * U); // almost nothing is missing now
        uint256 missing = GOAL - reserveOf(token);
        assertLt(missing, 100 * U);
        uint256 snap2 = vm.snapshotState();
        vm.prank(bob);
        vm.expectRevert(SwapentaCurve.TooLittle.selector);
        curve.buy{value: 100 * U}(token, full, block.timestamp); // the old price is gone
        vm.revertToState(snap2);
        vm.prank(bob);
        uint256 part = curve.buy{value: 100 * U}(token, (full * 90) / 100, block.timestamp);
        assertGt(part, 0);
        assertTrue(movedOf(token));
    }

    function test_aSaleRespectsItsLimit() public {
        uint256 got = buy(bob, 500 * U);
        uint256 snap = vm.snapshotState();
        uint256 fair = sell(bob, got);
        vm.revertToState(snap);
        vm.startPrank(bob);
        LaunchToken(token).approve(address(curve), got);
        vm.expectRevert(SwapentaCurve.TooLittle.selector);
        curve.sell(token, got, fair + 1, block.timestamp);
        assertEq(curve.sell(token, got, fair, block.timestamp), fair);
        vm.stopPrank();
    }

    function test_oldRequestsExpire() public {
        vm.warp(1_000);
        vm.prank(bob);
        vm.expectRevert(SwapentaCurve.Expired.selector);
        curve.buy{value: 1 * U}(token, 0, 999);
    }

    function test_reenteringGainsNothing() public {
        Reenter r = new Reenter{value: 0}(curve, token, U);
        vm.deal(address(r), 100 * U);
        r.go();
        assertEq(r.tried(), 1);
        assertEq(r.worked(), 0);
        vm.deal(address(r), 50_000 * U);
        r.finish(40_000 * U);
        assertEq(r.tried(), 2);
        assertEq(r.worked(), 0);
        assertTrue(movedOf(token));
    }

    // Big trades

    function test_aHugeSaleIsPaidInFull() public {
        uint256 big = buy(alice, 12_000 * U);
        uint256 small = buy(bob, 100 * U);
        uint256 a = sell(alice, big);
        uint256 b = sell(bob, small);
        emit log_named_decimal_uint("first buyer paid 12,000 and received, QMS", a, 18);
        emit log_named_decimal_uint("later buyer paid 100 and received, QMS", b, 18);
        assertGt(b, 0);
        assertLt(reserveOf(token), 100);
    }

    // Fees

    function test_feesReachOnlyTheTreasury() public {
        uint256 got = buy(bob, 1_000 * U);
        assertEq(curve.fees(), 3 * U);
        sell(bob, got);
        uint256 all = curve.fees();
        assertApproxEqAbs(all, (5_991 * U) / 1_000, U / 1_000);
        uint256 before = treasury.balance;
        vm.prank(attacker);
        curve.collectFees();
        assertEq(treasury.balance - before, all);
        assertEq(curve.fees(), 0);
    }

    function test_theCreatorHasNoPower() public {
        buy(bob, 100 * U);
        uint256 has = held(bob);
        bytes4[9] memory calls = [
            bytes4(keccak256("mint(address,uint256)")),
            bytes4(keccak256("burnFrom(address,uint256)")),
            bytes4(keccak256("freeze(address)")),
            bytes4(keccak256("blacklist(address)")),
            bytes4(keccak256("pause()")),
            bytes4(keccak256("withdraw()")),
            bytes4(keccak256("setGoal(address,uint256)")),
            bytes4(keccak256("transferOwnership(address)")),
            bytes4(keccak256("move(address)"))
        ];
        address[3] memory who = [alice, treasury, address(curve)];
        for (uint256 i; i < calls.length; ++i) {
            for (uint256 j; j < 3; ++j) {
                vm.startPrank(who[j]);
                (bool x,) = token.call(abi.encodePacked(calls[i], abi.encode(bob, has)));
                (bool y,) = address(curve).call(abi.encodePacked(calls[i], abi.encode(bob, has)));
                vm.stopPrank();
                assertFalse(x || y);
            }
        }
        assertEq(held(bob), has);
    }

    // The treasury

    /// The treasury can receive fees. It cannot reach a reserve, a token or a rule.
    function test_theTreasuryCanOnlyReceiveFees() public {
        buy(bob, 5_000 * U);
        uint256 reserve = reserveOf(token);
        uint256 owed = curve.fees();
        bytes4[8] memory calls = [
            bytes4(keccak256("withdraw(uint256)")),
            bytes4(keccak256("withdrawAll()")),
            bytes4(keccak256("sweep(address)")),
            bytes4(keccak256("rescue(address,uint256)")),
            bytes4(keccak256("setFee(uint256)")),
            bytes4(keccak256("setTreasury(address)")),
            bytes4(keccak256("setPriceSource(address)")),
            bytes4(keccak256("setGoalUsd(uint256)"))
        ];
        for (uint256 i; i < calls.length; ++i) {
            vm.prank(treasury);
            (bool done,) = address(curve).call(abi.encodePacked(calls[i], abi.encode(treasury, reserve)));
            assertFalse(done);
        }
        uint256 before = treasury.balance;
        vm.startPrank(treasury);
        assertEq(curve.collectFees(), owed);
        assertEq(curve.collectFees(), 0); // nothing the second time
        vm.stopPrank();
        assertEq(treasury.balance - before, owed);
        assertEq(address(curve).balance, reserve);
        assertGt(sell(bob, held(bob)), 0);
    }

    /// A treasury that refuses payment delays its own fees and nobody's trade.
    function test_aBrokenTreasuryBlocksNobody() public {
        BrokenTreasury broken = new BrokenTreasury();
        vm.prank(treasury);
        factory.proposeTreasury(address(broken));
        broken.accept(factory);
        uint256 got = buy(bob, 5_000 * U);
        vm.expectRevert();
        curve.collectFees();
        assertGt(curve.fees(), 0);
        assertGt(sell(bob, got / 2), 0);
        buy(attacker, 50_000 * U);
        assertTrue(movedOf(token));
        assertEq(address(curve).balance, curve.fees());
    }

    /// A treasury contract that calls back while it is being paid.
    function test_aHostileTreasuryGainsNothing() public {
        HostileTreasury hostile = new HostileTreasury(curve, token);
        vm.prank(treasury);
        factory.proposeTreasury(address(hostile));
        hostile.accept(factory);
        buy(bob, 5_000 * U);
        uint256 reserve = reserveOf(token);
        uint256 owed = curve.fees();
        curve.collectFees();
        assertEq(address(hostile).balance, owed);
        assertEq(hostile.worked(), 0);
        assertEq(address(curve).balance, reserve);
    }

    function test_strayPaymentsAreRefused() public {
        vm.prank(bob);
        (bool done,) = address(curve).call{value: 1 ether}("");
        assertFalse(done);
    }

    /// Everyone leaves, in any order. All of the reserve is paid out and only fees stay.
    function test_everyoneCanLeave() public {
        address[3] memory users = [alice, bob, attacker];
        for (uint256 round; round < 3; ++round) {
            for (uint256 i; i < 3; ++i) {
                buy(users[i], (i + 1) * 700 * U);
            }
        }
        for (uint256 i; i < 3; ++i) {
            sell(users[(i + 1) % 3], held(users[(i + 1) % 3]));
        }
        assertEq(soldOf(token), 0);
        assertLt(reserveOf(token), 1_000);
        assertEq(address(curve).balance, reserveOf(token) + curve.fees());
    }

    function test_zeroAndTinyTrades() public {
        vm.startPrank(bob);
        vm.expectRevert(SwapentaCurve.TooLittle.selector);
        curve.buy{value: 0}(token, 0, block.timestamp);
        vm.expectRevert(SwapentaCurve.TooLittle.selector);
        curve.buy{value: 1}(token, 0, block.timestamp); // the fee is rounded up and takes it all
        vm.expectRevert(SwapentaCurve.TooLittle.selector);
        curve.sell(token, 0, 0, block.timestamp);
        vm.expectRevert(SwapentaCurve.Unknown.selector);
        curve.buy{value: 1 ether}(address(tokenA), 0, block.timestamp);
        vm.expectRevert(); // more than anyone bought
        curve.sell(token, 1e18, 0, block.timestamp);
        vm.stopPrank();
    }

    function test_twoTokensNeverShareMoney() public {
        address second = launch(bob, "Second Coin");
        buy(alice, 5_000 * U);
        uint256 first = reserveOf(token);
        address keep = token;
        token = second;
        uint256 got = buy(attacker, 9_000 * U);
        sell(attacker, got);
        assertLt(reserveOf(second), 1_000);
        assertEq(reserveOf(keep), first);
        token = keep;
        assertGt(sell(alice, held(alice)), 0);
    }

    // Any amounts

    function testFuzz_aRoundTripNeverPays(uint256 first, uint256 second) public {
        first = bound(first, 1e6, 15_000 * U);
        second = bound(second, 1e6, 4_000 * U);
        buy(alice, first);
        uint256 before = attacker.balance;
        uint256 got = buy(attacker, second);
        sell(attacker, got);
        assertLt(attacker.balance, before);
    }
}

contract CurveHandler is Test {
    SwapentaCurve private immutable curve;
    SwapentaRouter private immutable router;
    address private immutable wqms;
    address[2] public tokens;
    address[3] private users;
    uint256 public bought;
    uint256 public sold;
    uint256 public poolTrades;
    uint256 private immutable U;

    constructor(SwapentaCurve c, SwapentaRouter r, address w, address[2] memory t, address[3] memory u, uint256 unit) {
        (curve, router, wqms, tokens, users, U) = (c, r, w, t, u, unit);
    }

    function buy(uint256 t, uint256 who, uint256 amount) external {
        address user = users[who % 3];
        amount = bound(amount, 1e6, 6_000 * U);
        if (user.balance < amount) return;
        vm.prank(user);
        try curve.buy{value: amount}(tokens[t % 2], 0, block.timestamp) {
            ++bought;
        } catch (bytes memory why) {
            assertEq(bytes4(why), SwapentaCurve.AlreadyMoved.selector);
        }
    }

    function sell(uint256 t, uint256 who, uint256 share) external {
        address user = users[who % 3];
        LaunchToken token = LaunchToken(tokens[t % 2]);
        uint256 amount = (token.balanceOf(user) * bound(share, 1, 100)) / 100;
        if (amount < 1e18) return;
        vm.startPrank(user);
        (, bool moved,,,) = curve.curves(address(token));
        if (moved) {
            token.approve(address(router), amount);
            address[] memory p = new address[](2);
            (p[0], p[1]) = (address(token), wqms);
            router.swapExactInput(amount, 0, p, user, block.timestamp, true); // must never fail
            ++poolTrades;
        } else {
            token.approve(address(curve), amount);
            curve.sell(address(token), amount, 0, block.timestamp); // must never fail
            ++sold;
        }
        vm.stopPrank();
    }

    function send(uint256 t, uint256 from, uint256 to, uint256 share) external {
        LaunchToken token = LaunchToken(tokens[t % 2]);
        address user = users[from % 3];
        uint256 amount = (token.balanceOf(user) * bound(share, 0, 100)) / 100;
        vm.prank(user);
        token.transfer(users[to % 3], amount);
    }

    function collect() external {
        curve.collectFees();
    }
}

abstract contract CurveInvariantTests is CurveBase {
    CurveHandler internal handler;
    address internal second;

    function setUp() public virtual override {
        super.setUp();
        second = launch(bob, "Second Coin");
        handler = new CurveHandler(curve, router, address(wqms), [token, second], [alice, bob, attacker], U);
        targetContract(address(handler));
    }

    /// Every QMS that belongs to buyers is in the contract, for both tokens together.
    function invariant_theMoneyIsThere() public view {
        assertEq(address(curve).balance, reserveOf(token) + reserveOf(second) + curve.fees());
    }

    function invariant_oneBillionEach() public view {
        for (uint256 i; i < 2; ++i) {
            LaunchToken t = LaunchToken(i == 0 ? token : second);
            assertEq(t.totalSupply(), 1e27);
            uint256 users = t.balanceOf(alice) + t.balanceOf(bob) + t.balanceOf(attacker);
            address p = factory.getPair(address(t), address(wqms));
            assertEq(users + t.balanceOf(address(curve)) + t.balanceOf(p), 1e27);
            if (!movedOf(address(t))) {
                assertEq(users, soldOf(address(t)));
                assertEq(t.balanceOf(p), 0);
                assertLt(reserveOf(address(t)), GOAL);
                assertEq(t.balanceOf(address(curve)), 1e27 - soldOf(address(t)));
            } else {
                assertEq(t.balanceOf(address(curve)), 0);
                assertEq(SwapentaPair(p).balanceOf(LOCKED), SwapentaPair(p).totalSupply());
            }
        }
    }

    function test_theHandlerReachesBothStages() public {
        for (uint256 i; i < 5; ++i) {
            handler.buy(0, i, 5_000 * U);
        }
        handler.sell(1, 0, 50);
        handler.sell(0, 0, 50);
        assertTrue(movedOf(token));
        assertEq(handler.poolTrades(), 1);
    }
}

/// The goal that was asked for on a real network: 10,000 dollars, 20,000 QMS at 0.50.
contract CurveTest is CurveTests {
    // The price source

    function test_aBadPriceStopsNewTokensAndNothingElse() public {
        vm.warp(1_000_000);
        uint256[2][5] memory bad = [
            [uint256(0), 1_000_000],
            [uint256(0.5e18), 1_000_001],
            [uint256(0.5e18), 996_399],
            [uint256(1), 1_000_000],
            [uint256(1e24), 1_000_000]
        ];
        for (uint256 i; i < 5; ++i) {
            source.set(bad[i][0], bad[i][1]);
            vm.expectRevert(SwapentaCurve.BadPrice.selector);
            curve.create("Sun Coin", "SUN", 0);
        }
        uint256 got = buy(bob, 100 * U);
        assertGt(sell(bob, got), 99 * U);
    }

    function test_aLaterPriceChangesOnlyLaterTokens() public {
        buy(bob, 1_000 * U);
        source.set(5e18, block.timestamp); // ten times higher
        address second = launch(bob, "Second Coin");
        (,, uint256 goal,,) = curve.curves(token);
        (,, uint256 goal2,,) = curve.curves(second);
        assertEq(goal, GOAL);
        assertEq(goal2, GOAL / 10);
        assertFalse(movedOf(token));
    }

    function testFuzz_anyPathEndsAtTheSamePlace(uint256[8] memory amounts, uint256 usd) public {
        source.set(bound(usd, 1e13, 1e21), block.timestamp);
        token = launch(bob, "Any Coin");
        pool = pairOf(token, address(wqms));
        (,, uint256 goal,,) = curve.curves(token);
        vm.deal(bob, type(uint128).max);
        for (uint256 i; i < 8 && !movedOf(token); ++i) {
            buy(bob, bound(amounts[i], goal / 1e6, goal / 2));
            if (!movedOf(token) && i % 2 == 1) sell(bob, held(bob) / 3);
        }
        if (!movedOf(token)) buy(bob, goal * 2);
        (uint256 qms, uint256 tokens) = poolState();
        assertLe(qms, goal);
        assertGe(qms, goal - goal / 1e6);
        assertGe(tokens, 200_000_000e18);
        assertApproxEqRel(tokens, 200_000_000e18, 1e13);
        assertEq(held(bob) + tokens, 1e27);
    }
}

contract CurveInvariants is CurveInvariantTests {}

/// The same 10,000 dollars with a made-up price of 500 dollars, so that 20 test QMS are enough.
abstract contract TestnetSetting is CurveBase {
    function setUp() public virtual override {
        vm.chainId(19480);
        super.setUp();
    }

    function setting() internal virtual override returns (uint256, IPriceSource) {
        return (10_000e18, new TestReferencePrice(500e18));
    }
}

contract TestnetCurveTest is CurveTests, TestnetSetting {
    function setUp() public override(CurveBase, TestnetSetting) {
        super.setUp();
    }

    function setting() internal override(CurveBase, TestnetSetting) returns (uint256, IPriceSource) {
        return super.setting();
    }

    function test_theGoalIsTwentyQms() public view {
        assertEq(GOAL, 20 ether);
        assertEq(curve.currentGoal(), 20 ether);
        (,, uint256 goal,,) = curve.curves(token);
        assertEq(goal, 20 ether);
    }

    /// The test price answers on QMS Testnet and nowhere else, so nothing can be created with it on another network.
    function test_theTestPriceNeverWorksOnAnotherNetwork() public {
        vm.chainId(1);
        vm.expectRevert(TestReferencePrice.TestnetOnly.selector);
        new TestReferencePrice(500e18);
        vm.expectRevert(TestReferencePrice.TestnetOnly.selector);
        feed.usdPerQms();
        vm.expectRevert(TestReferencePrice.TestnetOnly.selector);
        curve.create("Sun Coin", "SUN", 0);
        vm.chainId(31_337);
        vm.expectRevert(TestReferencePrice.TestnetOnly.selector);
        curve.currentGoal();
    }

    function test_namesArePlain() public {
        string[8] memory bad = [
            "", " Moon", "Moon ", "Moon  Coin", "Moon-Coin", "abcdefghijklmnopqrstuvwxyzABCDEFG", unicode"Мoon", "<b>"
        ];
        for (uint256 i; i < 8; ++i) {
            vm.expectRevert(SwapentaCurve.InvalidName.selector);
            curve.create(bad[i], "GOOD", 0);
        }
        string[6] memory symbols = ["", "A", "ABCDEFGHIJK", "A B", "$AB", unicode"ΑΒ"];
        for (uint256 i; i < 6; ++i) {
            vm.expectRevert(SwapentaCurve.InvalidSymbol.selector);
            curve.create("Good", symbols[i], 0);
        }
    }

    function test_theNonceWorksOnlyForItsFinderAndIsRecorded() public {
        bytes32 code = curve.initCodeHash("Sun Coin", "MOON");
        uint96 nonce;
        address made;
        while (uint16(uint160(made = addressFor(alice, nonce, code))) != 0x5555) ++nonce;
        vm.prank(bob);
        vm.expectRevert(SwapentaCurve.WrongEnding.selector);
        curve.create("Sun Coin", "MOON", nonce);
        vm.prank(alice);
        assertEq(curve.create("Sun Coin", "MOON", nonce), made);
        assertEq(curve.tokenCount(alice), 2);
        assertEq(curve.tokenAt(alice, 0), token);
        assertEq(curve.tokenAt(alice, 1), made);
        assertEq(curve.creatorOf(made), alice);
        assertTrue(curve.isCreated(made));
        assertFalse(curve.isCreated(address(tokenA)));
    }
}

contract TestnetCurveInvariants is CurveInvariantTests, TestnetSetting {
    function setUp() public override(CurveInvariantTests, TestnetSetting) {
        super.setUp();
    }

    function setting() internal override(CurveBase, TestnetSetting) returns (uint256, IPriceSource) {
        return super.setting();
    }
}
