// SPDX-License-Identifier: MIT
pragma solidity 0.8.30;

import {IERC20Metadata} from "@openzeppelin/contracts/token/ERC20/extensions/IERC20Metadata.sol";
import {Test} from "forge-std/Test.sol";
import {SwapentaFactory} from "../src/SwapentaFactory.sol";
import {SwapentaPair} from "../src/SwapentaPair.sol";
import {SwapentaRouter} from "../src/SwapentaRouter.sol";

/// The outside test tokens and the old pools, with the contracts that are live on QMS Testnet. Runs on a local copy and
/// broadcasts nothing.
contract OutsideTokensForkTest is Test {
    SwapentaFactory private constant FACTORY = SwapentaFactory(0x562F233291FEd5990cf244e9a6187f761BeE8C88);
    SwapentaRouter private constant ROUTER = SwapentaRouter(payable(0x504bDa0c9B24dFEd85a464D0832d2b78bc95B044));
    address private constant WQMS = 0x9450eDe6d8b44133db530873928168421996fBCF;
    address private constant TUSD = 0xf27B542087336Bc8c5E25E1b1CC39b77347e0397;

    address private alice = makeAddr("alice");
    address[4] private fresh = [
        0x5D1386fC130143F92511bC2D18124D3E414ed429,
        0xDd4D61DF875cc613E1372c78827a5F4C2741bf11,
        0x43D7c8434A5290a32C8725224870ad6f85132a31,
        0x5eBfE302200a5b22E182a5C0D10444Fe44b2A678
    ];
    address[4] private old = [
        0x27ceFDFD653B5305159e8c9aF8C6462796372863,
        0xa41fa867f8d93eA298b1b6cC3241B0880666E0f1,
        0xeAc91730f8fc637B73491CD814CD86b9336e7018,
        0xeB953A37C4e5AB93E1E5c4ee30fdAB513826EC12
    ];

    function setUp() public {
        string memory network = vm.readFile("../config/networks/testnet.json");
        vm.createSelectFork(vm.parseJsonString(network, ".rpcUrl"));
        vm.deal(alice, 100 ether);
    }

    function pathOf(address x, address y) private pure returns (address[] memory p) {
        p = new address[](2);
        (p[0], p[1]) = (x, y);
    }

    function test_newTokensWorkAgainstQms() public {
        for (uint256 i; i < 4; ++i) {
            IERC20Metadata token = IERC20Metadata(fresh[i]);
            uint256 one = 10 ** token.decimals();
            deal(address(token), alice, 100 * one);
            vm.startPrank(alice);
            uint256 before = token.balanceOf(address(this));
            token.transfer(address(this), one);
            assertEq(token.balanceOf(address(this)) - before, one, "a transfer tax");
            token.approve(address(ROUTER), type(uint256).max);
            (,, uint256 lp) =
                ROUTER.addLiquidity{value: 2 ether}(address(token), WQMS, one, 2 ether, 0, 0, alice, block.timestamp);
            uint256 quoted = ROUTER.getAmountsOut(0.1 ether, pathOf(WQMS, address(token)))[1];
            before = token.balanceOf(alice);
            ROUTER.swapExactInput{value: 0.1 ether}(
                0.1 ether, quoted, pathOf(WQMS, address(token)), alice, block.timestamp, false
            );
            assertEq(token.balanceOf(alice) - before, quoted);
            ROUTER.swapExactInput(quoted, 1, pathOf(address(token), WQMS), alice, block.timestamp, true);
            SwapentaPair pair = SwapentaPair(FACTORY.getPair(address(token), WQMS));
            pair.approve(address(ROUTER), lp);
            ROUTER.removeLiquidity(address(token), WQMS, lp, 1, 1, alice, block.timestamp, true);
            vm.stopPrank();
            assertEq(token.balanceOf(address(ROUTER)), 0);
        }
    }

    /// Whatever the website lists, liquidity can leave the old pools.
    function test_oldPoolsStillPayOut() public {
        address owner = 0xd8b41919BF354193AB6FFD39f5fFc327510d308A;
        vm.startPrank(owner);
        for (uint256 i; i < 4; ++i) {
            SwapentaPair pair = SwapentaPair(FACTORY.getPair(old[i], TUSD));
            uint256 shares = pair.balanceOf(owner) / 10;
            if (shares == 0) continue; // already withdrawn
            pair.approve(address(ROUTER), shares);
            (uint256 x, uint256 y) = ROUTER.removeLiquidity(old[i], TUSD, shares, 1, 1, owner, block.timestamp, false);
            assertGt(x, 0);
            assertGt(y, 0);
        }
        vm.stopPrank();
    }
}
