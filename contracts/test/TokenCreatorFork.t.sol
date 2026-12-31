// SPDX-License-Identifier: MIT
pragma solidity 0.8.30;

import {IERC20} from "@openzeppelin/contracts/token/ERC20/IERC20.sol";
import {Test} from "forge-std/Test.sol";
import {CreatedToken} from "../src/creator/CreatedToken.sol";
import {SwapentaTokenCreator} from "../src/creator/SwapentaTokenCreator.sol";
import {SwapentaFactory} from "../src/SwapentaFactory.sol";
import {SwapentaPair} from "../src/SwapentaPair.sol";
import {SwapentaRouter} from "../src/SwapentaRouter.sol";

/// A created token with the factory, router, WQMS and tUSD that are live on QMS Testnet. Runs on a local copy and
/// broadcasts nothing.
contract TokenCreatorForkTest is Test {
    SwapentaFactory private constant FACTORY = SwapentaFactory(0x562F233291FEd5990cf244e9a6187f761BeE8C88);
    SwapentaRouter private constant ROUTER = SwapentaRouter(payable(0x504bDa0c9B24dFEd85a464D0832d2b78bc95B044));
    address private constant WQMS = 0x9450eDe6d8b44133db530873928168421996fBCF;
    address private constant TUSD = 0xf27B542087336Bc8c5E25E1b1CC39b77347e0397;

    address private alice = makeAddr("alice");
    CreatedToken private token;

    function setUp() public {
        string memory network = vm.readFile("../config/networks/testnet.json");
        vm.createSelectFork(vm.parseJsonString(network, ".rpcUrl"));
        assertEq(block.chainid, 19480);
        SwapentaTokenCreator creator = new SwapentaTokenCreator();
        vm.deal(alice, 100 ether);
        deal(TUSD, alice, 10_000e6);
        vm.startPrank(alice);
        token = CreatedToken(creator.create("Moon Coin", "MOON", 1_000_000));
        token.approve(address(ROUTER), type(uint256).max);
        IERC20(TUSD).approve(address(ROUTER), type(uint256).max);
        vm.stopPrank();
    }

    function test_liveContractsAgainstTusd() public {
        vm.startPrank(alice);
        (,, uint256 lp) =
            ROUTER.addLiquidity(address(token), TUSD, 100_000e18, 1_000e6, 100_000e18, 1_000e6, alice, block.timestamp);
        SwapentaPair pair = SwapentaPair(FACTORY.getPair(address(token), TUSD));
        address[] memory p = new address[](2);
        (p[0], p[1]) = (TUSD, address(token));
        uint256 quoted = ROUTER.getAmountsOut(10e6, p)[1];
        uint256 before = token.balanceOf(alice);
        ROUTER.swapExactInput(10e6, quoted, p, alice, block.timestamp, false);
        assertEq(token.balanceOf(alice) - before, quoted);
        vm.expectRevert(abi.encodeWithSelector(SwapentaFactory.PairExists.selector, address(pair)));
        FACTORY.createPair(TUSD, address(token));
        pair.approve(address(ROUTER), lp);
        ROUTER.removeLiquidity(address(token), TUSD, lp, 1, 1, alice, block.timestamp, false);
        vm.stopPrank();
        assertEq(token.balanceOf(address(ROUTER)), 0);
        assertEq(token.balanceOf(alice) + token.balanceOf(address(pair)), token.totalSupply());
    }

    function test_liveContractsAgainstQms() public {
        vm.startPrank(alice);
        (,, uint256 lp) = ROUTER.addLiquidity{value: 5 ether}(
            address(token), WQMS, 500e18, 5 ether, 500e18, 5 ether, alice, block.timestamp
        );
        address[] memory p = new address[](2);
        (p[0], p[1]) = (address(token), WQMS);
        uint256 before = alice.balance;
        ROUTER.swapExactInput(5e18, 1, p, alice, block.timestamp, true);
        assertGt(alice.balance, before);
        SwapentaPair pair = SwapentaPair(FACTORY.getPair(address(token), WQMS));
        pair.approve(address(ROUTER), lp);
        ROUTER.removeLiquidity(address(token), WQMS, lp, 1, 1, alice, block.timestamp, true);
        vm.stopPrank();
        assertEq(token.balanceOf(address(ROUTER)), 0);
    }
}
