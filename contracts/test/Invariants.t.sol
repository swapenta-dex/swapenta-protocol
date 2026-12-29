// SPDX-License-Identifier: MIT
pragma solidity 0.8.30;

import {Math} from "@openzeppelin/contracts/utils/math/Math.sol";
import {Base} from "./Base.sol";
import {SwapentaPair} from "../src/SwapentaPair.sol";
import {SwapentaRouter} from "../src/SwapentaRouter.sol";
import {MockToken} from "./mocks/Tokens.sol";
import {Test} from "forge-std/Test.sol";

/// Random users trading, depositing, withdrawing, donating and collecting in any order.
contract Handler is Test {
    SwapentaRouter private immutable router;
    SwapentaPair private immutable pair;
    MockToken[2] private tokens;
    address[3] private users;

    uint256[2] public expectedFees; // independently tracked treasury entitlement
    uint256 public swaps;
    uint256 public deposits;
    uint256 public withdrawals;
    bool public shareValueFell;

    constructor(SwapentaRouter router_, SwapentaPair pair_, address[3] memory users_) {
        (router, pair, users) = (router_, pair_, users_);
        tokens = [MockToken(pair_.token0()), MockToken(pair_.token1())];
    }

    /// Value of one share, k / supply^2, must never fall. Compared in 512 bits to avoid rounding excuses.
    modifier tracksShareValue() {
        (uint256 kBefore, uint256 sBefore) = _kAndSupply();
        _;
        (uint256 kAfter, uint256 sAfter) = _kAndSupply();
        (uint256 hiNew, uint256 loNew) = Math.mul512(kAfter, sBefore * sBefore);
        (uint256 hiOld, uint256 loOld) = Math.mul512(kBefore, sAfter * sAfter);
        if (hiNew < hiOld || (hiNew == hiOld && loNew < loOld)) shareValueFell = true;
    }

    function swap(uint256 who, bool zeroForOne, uint256 amount) external tracksShareValue {
        address user = users[who % 3];
        amount = bound(amount, 1e4, 1e24);
        uint256 i = zeroForOne ? 0 : 1;
        uint256 unclaimed = _surplus(i);
        address[] memory p = new address[](2);
        (p[0], p[1]) = (address(tokens[i]), address(tokens[1 - i]));
        vm.prank(user);
        try router.swapExactInput(amount, 0, p, user, block.timestamp, false) {
            expectedFees[i] += (amount + unclaimed) * 5 / 10_000;
            ++swaps;
        } catch {}
    }

    function deposit(uint256 who, uint256 x, uint256 y) external tracksShareValue {
        address user = users[who % 3];
        (x, y) = (bound(x, 1e4, 1e24), bound(y, 1e4, 1e24));
        vm.prank(user);
        try router.addLiquidity(address(tokens[0]), address(tokens[1]), x, y, 0, 0, user, block.timestamp) {
            ++deposits;
        } catch {}
    }

    function withdraw(uint256 who, uint256 share) external tracksShareValue {
        address user = users[who % 3];
        uint256 balance = pair.balanceOf(user);
        if (balance == 0) return;
        share = bound(share, 1, balance);
        vm.startPrank(user);
        pair.approve(address(router), share);
        try router.removeLiquidity(address(tokens[0]), address(tokens[1]), share, 0, 0, user, block.timestamp, false) {
            ++withdrawals;
        } catch {}
        vm.stopPrank();
    }

    function donate(uint256 who, bool first, uint256 amount) external {
        vm.prank(users[who % 3]);
        tokens[first ? 0 : 1].transfer(address(pair), bound(amount, 1, 1e20));
    }

    function collect(bool first) external {
        pair.collectProtocolFee(address(tokens[first ? 0 : 1]));
    }

    function _kAndSupply() private view returns (uint256, uint256) {
        (uint256 r0, uint256 r1) = pair.getReserves();
        return (r0 * r1, pair.totalSupply());
    }

    function _surplus(uint256 i) private view returns (uint256) {
        (uint256 r0, uint256 r1) = pair.getReserves();
        uint256 owed = i == 0 ? r0 + pair.protocolFee0() : r1 + pair.protocolFee1();
        return tokens[i].balanceOf(address(pair)) - owed;
    }
}

contract InvariantsTest is Base {
    Handler private handler;
    SwapentaPair private pair;

    function setUp() public override {
        super.setUp();
        add(alice, address(tokenA), address(tokenB), 1_000e18, 3_000e18);
        pair = pairOf(address(tokenA), address(tokenB));
        handler = new Handler(router, pair, [alice, bob, attacker]);
        targetContract(address(handler));
    }

    function invariant_poolIsAlwaysSolvent() public view {
        assertSolvent(pair);
    }

    function invariant_shareValueNeverFalls() public view {
        assertFalse(handler.shareValueFell());
    }

    function invariant_routerNeverHoldsFunds() public view {
        assertRouterEmpty();
    }

    function invariant_treasuryGetsExactlyItsShare() public view {
        assertEq(MockToken(pair.token0()).balanceOf(treasury) + pair.protocolFee0(), handler.expectedFees(0));
        assertEq(MockToken(pair.token1()).balanceOf(treasury) + pair.protocolFee1(), handler.expectedFees(1));
    }

    function invariant_poolNeverEmpties() public view {
        (uint256 r0, uint256 r1) = pair.getReserves();
        assertGt(r0, 0);
        assertGt(r1, 0);
        assertGe(pair.totalSupply(), pair.MINIMUM_LIQUIDITY());
    }

    /// Guards against a handler that silently does nothing.
    function afterInvariant() public view {
        assertGt(handler.swaps() + handler.deposits() + handler.withdrawals(), 0);
    }
}
