// SPDX-License-Identifier: MIT
pragma solidity 0.8.30;

import {Test} from "forge-std/Test.sol";
import {SwapentaFactory} from "../src/SwapentaFactory.sol";
import {SwapentaPair} from "../src/SwapentaPair.sol";
import {SwapentaRouter} from "../src/SwapentaRouter.sol";
import {WQMS} from "../src/WQMS.sol";
import {MockToken} from "./mocks/Tokens.sol";

abstract contract Base is Test {
    address internal treasury = makeAddr("treasury");
    address internal alice = makeAddr("alice");
    address internal bob = makeAddr("bob");
    address internal attacker = makeAddr("attacker");

    SwapentaFactory internal factory;
    SwapentaRouter internal router;
    WQMS internal wqms;
    MockToken internal tokenA;
    MockToken internal tokenB;

    function setUp() public virtual {
        factory = new SwapentaFactory(treasury);
        wqms = new WQMS();
        router = new SwapentaRouter(address(factory), address(wqms));
        tokenA = new MockToken("AAA", 18);
        tokenB = new MockToken("BBB", 18);
        address[3] memory users = [alice, bob, attacker];
        for (uint256 i; i < users.length; ++i) {
            fund(tokenA, users[i]);
            fund(tokenB, users[i]);
            vm.deal(users[i], 1_000_000 ether);
        }
    }

    function fund(MockToken token, address user) internal {
        token.mint(user, 1e30);
        vm.prank(user);
        token.approve(address(router), type(uint256).max);
    }

    function pairOf(address x, address y) internal view returns (SwapentaPair) {
        return SwapentaPair(factory.getPair(x, y));
    }

    function add(address user, address x, address y, uint256 amountX, uint256 amountY) internal returns (uint256 lp) {
        vm.prank(user);
        (,, lp) = router.addLiquidity(x, y, amountX, amountY, 0, 0, user, block.timestamp);
    }

    function path(address x, address y) internal pure returns (address[] memory p) {
        p = new address[](2);
        (p[0], p[1]) = (x, y);
    }

    function path(address x, address y, address z) internal pure returns (address[] memory p) {
        p = new address[](3);
        (p[0], p[1], p[2]) = (x, y, z);
    }

    function sell(address user, address x, address y, uint256 amount) internal returns (uint256) {
        vm.prank(user);
        return router.swapExactInput(amount, 0, path(x, y), user, block.timestamp, false);
    }

    function assertSolvent(SwapentaPair pair) internal view {
        (uint256 r0, uint256 r1) = pair.getReserves();
        assertGe(MockToken(pair.token0()).balanceOf(address(pair)), r0 + pair.protocolFee0(), "token0 insolvent");
        assertGe(MockToken(pair.token1()).balanceOf(address(pair)), r1 + pair.protocolFee1(), "token1 insolvent");
    }

    function assertRouterEmpty() internal view {
        assertEq(address(router).balance, 0);
        assertEq(tokenA.balanceOf(address(router)), 0);
        assertEq(tokenB.balanceOf(address(router)), 0);
        assertEq(wqms.balanceOf(address(router)), 0);
    }
}
