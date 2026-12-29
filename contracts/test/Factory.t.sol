// SPDX-License-Identifier: MIT
pragma solidity 0.8.30;

import {Base} from "./Base.sol";
import {SwapentaFactory} from "../src/SwapentaFactory.sol";
import {SwapentaPair} from "../src/SwapentaPair.sol";

contract FactoryTest is Base {
    function test_createPairSortsAndRegistersBothWays() public {
        address pair = factory.createPair(address(tokenB), address(tokenA));
        assertEq(factory.getPair(address(tokenA), address(tokenB)), pair);
        assertEq(factory.getPair(address(tokenB), address(tokenA)), pair);
        assertEq(factory.allPairs(0), pair);
        assertEq(factory.allPairsLength(), 1);
        assertLt(uint160(SwapentaPair(pair).token0()), uint160(SwapentaPair(pair).token1()));
        assertEq(address(SwapentaPair(pair).factory()), address(factory));
    }

    function test_createPairRejectsBadInput() public {
        vm.expectRevert(SwapentaFactory.IdenticalTokens.selector);
        factory.createPair(address(tokenA), address(tokenA));
        vm.expectRevert(abi.encodeWithSelector(SwapentaFactory.NotAContract.selector, address(0)));
        factory.createPair(address(0), address(tokenA));
        vm.expectRevert(abi.encodeWithSelector(SwapentaFactory.NotAContract.selector, alice));
        factory.createPair(address(tokenA), alice);
        address pair = factory.createPair(address(tokenA), address(tokenB));
        vm.expectRevert(abi.encodeWithSelector(SwapentaFactory.PairExists.selector, pair));
        factory.createPair(address(tokenB), address(tokenA));
    }

    function test_treasuryCannotStartAtZero() public {
        vm.expectRevert(SwapentaFactory.ZeroAddress.selector);
        new SwapentaFactory(address(0));
    }

    function test_treasuryChangeNeedsBothSteps() public {
        vm.prank(treasury);
        factory.proposeTreasury(bob);
        assertEq(factory.treasury(), treasury);
        vm.prank(bob);
        factory.acceptTreasury();
        assertEq(factory.treasury(), bob);
        assertEq(factory.pendingTreasury(), address(0));
        vm.prank(treasury);
        vm.expectRevert(SwapentaFactory.Unauthorized.selector);
        factory.proposeTreasury(treasury);
    }

    function test_strangersCannotTouchTreasury() public {
        vm.startPrank(attacker);
        vm.expectRevert(SwapentaFactory.Unauthorized.selector);
        factory.proposeTreasury(attacker);
        vm.expectRevert(SwapentaFactory.Unauthorized.selector);
        factory.acceptTreasury();
    }

    function test_proposalCanBeCancelled() public {
        vm.startPrank(treasury);
        factory.proposeTreasury(bob);
        factory.proposeTreasury(address(0));
        vm.stopPrank();
        vm.prank(bob);
        vm.expectRevert(SwapentaFactory.Unauthorized.selector);
        factory.acceptTreasury();
    }
}
