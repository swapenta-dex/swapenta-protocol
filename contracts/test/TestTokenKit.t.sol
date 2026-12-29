// SPDX-License-Identifier: MIT
pragma solidity 0.8.30;

import {Base} from "./Base.sol";
import {SwapentaPair} from "../src/SwapentaPair.sol";
import {TestToken, TestTokenKit} from "../src/testnet/TestTokenKit.sol";

contract TestTokenKitTest is Base {
    TestTokenKit private kit;

    function setUp() public override {
        super.setUp();
        kit = new TestTokenKit(alice, payable(address(router)));
    }

    function test_claimIsLimitedToOncePerDay() public {
        vm.startPrank(bob);
        kit.claim();
        assertEq(kit.tUSD().balanceOf(bob), 1_000e6);
        assertEq(kit.tBTC().balanceOf(bob), 0.01e8);
        vm.expectRevert(abi.encodeWithSelector(TestTokenKit.ClaimedRecently.selector, block.timestamp + 1 days));
        kit.claim();
        vm.warp(block.timestamp + 1 days);
        kit.claim();
        assertEq(kit.tETH().balanceOf(bob), 1e18);
    }

    function test_onlyTheKitCanMint() public {
        TestToken usd = kit.tUSD();
        vm.prank(alice);
        vm.expectRevert(TestToken.OnlyKit.selector);
        usd.mint(alice, 1);
    }

    function test_seedOpensFivePoolsOnceForTheOwner() public {
        vm.prank(bob);
        vm.expectRevert(TestTokenKit.OnlyOwner.selector);
        kit.seed{value: 1 ether}();

        vm.startPrank(alice);
        uint256 gasBefore = gasleft();
        kit.seed{value: 1 ether}();
        // One transaction may use at most 16,777,216 gas (EIP-7825). Leave room for a 20% margin.
        assertLt(gasBefore - gasleft(), 13_000_000);
        vm.expectRevert(TestTokenKit.AlreadySeeded.selector);
        kit.seed{value: 1 ether}();
        vm.stopPrank();

        assertEq(factory.allPairsLength(), 5);
        for (uint256 i; i < 5; ++i) {
            SwapentaPair pair = SwapentaPair(factory.allPairs(i));
            assertGt(pair.balanceOf(alice), 0);
            assertSolvent(pair);
        }
        assertEq(kit.tUSD().balanceOf(address(kit)), 0);
        assertEq(address(kit).balance, 0);
        // 100 tUSD per QMS, less 0.3% and price impact.
        uint256 out = router.getAmountsOut(0.001 ether, path(address(wqms), address(kit.tUSD())))[1];
        assertApproxEqRel(out, 0.0997e6, 0.002e18);
    }
}
