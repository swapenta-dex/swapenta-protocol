// SPDX-License-Identifier: MIT
pragma solidity 0.8.30;

import {Base} from "./Base.sol";
import {SwapentaPair} from "../src/SwapentaPair.sol";

/// The whole user journey on a local fork of the live network in config/networks/testnet.json. Broadcasts nothing.
contract ForkTest is Base {
    function setUp() public override {
        string memory network = vm.readFile("../config/networks/testnet.json");
        vm.createSelectFork(vm.parseJsonString(network, ".rpcUrl"));
        assertEq(block.chainid, vm.parseJsonUint(network, ".chainId"));
        super.setUp();
    }

    function test_fullJourneyOnQmsTestnetState() public {
        vm.startPrank(alice);
        (,, uint256 lp) = router.addLiquidity{value: 5 ether}(
            address(tokenA), address(wqms), 500e18, 5 ether, 500e18, 5 ether, alice, block.timestamp
        );
        router.swapExactInput{value: 0.1 ether}(
            0.1 ether, 9e18, path(address(wqms), address(tokenA)), alice, block.timestamp, false
        );
        SwapentaPair pair = pairOf(address(tokenA), address(wqms));
        pair.collectProtocolFee(address(wqms));
        assertEq(wqms.balanceOf(treasury), 0.00005 ether);
        pair.approve(address(router), lp);
        router.removeLiquidity(address(tokenA), address(wqms), lp, 1, 1, alice, block.timestamp, true);
        vm.stopPrank();
        assertRouterEmpty();
    }
}
