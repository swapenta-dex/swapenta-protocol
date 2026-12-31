// SPDX-License-Identifier: MIT
pragma solidity 0.8.30;

import {IERC20Errors} from "@openzeppelin/contracts/interfaces/draft-IERC6093.sol";
import {Base} from "./Base.sol";
import {CreatedToken} from "../src/creator/CreatedToken.sol";
import {SwapentaTokenCreator} from "../src/creator/SwapentaTokenCreator.sol";
import {SwapentaFactory} from "../src/SwapentaFactory.sol";
import {SwapentaPair} from "../src/SwapentaPair.sol";
import {SwapentaRouter} from "../src/SwapentaRouter.sol";

/// Creates tokens as a contract, and refuses or records any call it did not ask for.
contract SilentCreator {
    uint256 public calls;

    function create(SwapentaTokenCreator creator) external returns (CreatedToken) {
        return CreatedToken(creator.create("Silent", "SLNT", 1_000));
    }

    fallback() external payable {
        ++calls;
    }
}

/// Sells a created token for QMS, and uses the QMS payment to call back into everything.
contract Reentrant {
    SwapentaRouter private immutable router;
    SwapentaTokenCreator private immutable creator;
    CreatedToken public token;
    address private wqms;
    uint256 public attempts;
    uint256 public routerCallsThatWorked;

    constructor(SwapentaRouter router_, SwapentaTokenCreator creator_, address wqms_) payable {
        (router, creator, wqms) = (router_, creator_, wqms_);
        token = CreatedToken(creator.create("Loop", "LOOP", 1_000_000));
        token.approve(address(router), type(uint256).max);
        router.addLiquidity{value: msg.value}(
            address(token), wqms, 1_000e18, msg.value, 0, 0, address(this), block.timestamp
        );
    }

    function attack() external {
        router.swapExactInput(10e18, 0, _path(), address(this), block.timestamp, true);
    }

    function _path() private view returns (address[] memory p) {
        p = new address[](2);
        (p[0], p[1]) = (address(token), wqms);
    }

    receive() external payable {
        if (attempts != 0) return;
        ++attempts;
        try router.swapExactInput(10e18, 0, _path(), address(this), block.timestamp, true) {
            ++routerCallsThatWorked;
        } catch {}
        try router.addLiquidity(address(token), wqms, 1e18, 1e18, 0, 0, address(this), block.timestamp) {
            ++routerCallsThatWorked;
        } catch {}
        creator.create("Loop", "LOOP", 1_000_000); // allowed, and must be an ordinary separate token
        token.transfer(address(1), 1);
    }
}

contract TokenCreatorTest is Base {
    SwapentaTokenCreator internal creator;

    event TokenCreated(address indexed token, address indexed creator, string name, string symbol, uint256 supply);

    function setUp() public override {
        super.setUp();
        creator = new SwapentaTokenCreator();
    }

    function make(address user, string memory name, string memory symbol, uint256 supply)
        internal
        returns (CreatedToken)
    {
        vm.prank(user);
        return CreatedToken(creator.create(name, symbol, supply));
    }

    function moon(address user) internal returns (CreatedToken) {
        return make(user, "Moon Coin", "MOON", 1_000_000);
    }

    // Creation

    function test_wholeSupplyGoesToTheCreator() public {
        CreatedToken token = moon(alice);
        assertEq(token.name(), "Moon Coin");
        assertEq(token.symbol(), "MOON");
        assertEq(token.decimals(), 18);
        assertEq(token.totalSupply(), 1_000_000e18);
        assertEq(token.balanceOf(alice), 1_000_000e18);
        assertEq(token.balanceOf(address(creator)), 0);
        assertEq(token.balanceOf(treasury), 0);
    }

    function test_recordsTheTokenAndAnnouncesIt() public {
        address expected = predicted(alice, 0, "Moon Coin", "MOON", 1_000_000);
        vm.expectEmit(address(creator));
        emit TokenCreated(expected, alice, "Moon Coin", "MOON", 1_000_000);
        CreatedToken token = moon(alice);
        assertEq(address(token), expected);
        assertTrue(creator.isCreated(address(token)));
        assertEq(creator.creatorOf(address(token)), alice);
        assertEq(creator.tokenCount(alice), 1);
        assertEq(creator.tokenAt(alice, 0), address(token));
    }

    function test_severalTokensFromSeveralWalletsStaySeparate() public {
        address[3] memory users = [alice, bob, attacker];
        address[9] memory made;
        for (uint256 i; i < 9; ++i) {
            // the same details every time
            made[i] = address(moon(users[i % 3]));
        }
        for (uint256 i; i < 9; ++i) {
            address user = users[i % 3];
            assertEq(creator.creatorOf(made[i]), user);
            assertEq(creator.tokenAt(user, i / 3), made[i]);
            assertEq(CreatedToken(made[i]).balanceOf(user), 1_000_000e18);
            for (uint256 j; j < i; ++j) {
                assertTrue(made[i] != made[j]);
            }
        }
        for (uint256 u; u < 3; ++u) {
            assertEq(creator.tokenCount(users[u]), 3);
        }
        vm.prank(alice);
        CreatedToken(made[0]).transfer(bob, 5e18);
        assertEq(CreatedToken(made[1]).balanceOf(bob), 1_000_000e18, "another token moved");
    }

    function test_otherPeopleCannotChangeYourNextAddress() public {
        address expected = predicted(alice, 0, "Moon Coin", "MOON", 1_000_000);
        moon(attacker);
        moon(bob);
        assertEq(address(moon(alice)), expected);
    }

    function test_onlyTokensMadeHereCount() public {
        CreatedToken outside = new CreatedToken("Moon Coin", "MOON", 1e24, attacker);
        assertFalse(creator.isCreated(address(outside)));
        assertFalse(creator.isCreated(address(tokenA)));
        assertFalse(creator.isCreated(address(0)));
        assertFalse(creator.isCreated(address(creator)));
        vm.expectRevert();
        creator.tokenAt(alice, 0);
    }

    // Limits and invalid values

    function test_supplyLimits() public {
        assertEq(make(alice, "One", "ONE", 1).totalSupply(), 1e18);
        assertEq(make(alice, "Max", "MAX", creator.MAX_SUPPLY()).totalSupply(), 1e33);
        assertLt(1e33, type(uint112).max);
        uint256[4] memory wrong = [0, creator.MAX_SUPPLY() + 1, type(uint256).max / 1e18 + 1, type(uint256).max];
        for (uint256 i; i < wrong.length; ++i) {
            vm.expectRevert(SwapentaTokenCreator.InvalidSupply.selector);
            creator.create("Wrong", "WRONG", wrong[i]);
        }
    }

    function test_nameRules() public {
        string[6] memory good =
            ["a", "Z9", "Moon Coin", "A B C D", "0123456789 ABCDEFGHIJ abcdefghij", "abcdefghijklmnopqrstuvwxyzABCDEF"];
        for (uint256 i; i < good.length; ++i) {
            assertEq(make(alice, good[i], "GOOD", 1).name(), good[i]);
        }
        string[14] memory bad = [
            "",
            " ",
            " Moon",
            "Moon ",
            "Moon  Coin",
            "abcdefghijklmnopqrstuvwxyzABCDEFG",
            "Moon-Coin",
            "Moon\nCoin",
            "Moon\x00",
            "<b>Moon</b>",
            unicode"Мoon", // the first letter is Cyrillic
            unicode"Moon\u202e",
            unicode"Moon\u200b",
            unicode"🌙"
        ];
        for (uint256 i; i < bad.length; ++i) {
            vm.expectRevert(SwapentaTokenCreator.InvalidName.selector);
            creator.create(bad[i], "GOOD", 1);
        }
    }

    function test_symbolRules() public {
        string[4] memory good = ["AB", "a1", "ABCDEFGHIJ", "0123456789"];
        for (uint256 i; i < good.length; ++i) {
            assertEq(make(alice, "Good", good[i], 1).symbol(), good[i]);
        }
        string[9] memory bad = ["", "A", "ABCDEFGHIJK", "A B", " AB", "AB ", "$AB", "A_B", unicode"ΑΒ"];
        for (uint256 i; i < bad.length; ++i) {
            vm.expectRevert(SwapentaTokenCreator.InvalidSymbol.selector);
            creator.create("Good", bad[i], 1);
        }
    }

    /// Every single byte, checked against a list written out by hand.
    function test_everyCharacter() public {
        bytes memory allowed = "0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz";
        uint256 accepted;
        for (uint256 c; c < 256; ++c) {
            bool ok;
            for (uint256 i; i < allowed.length; ++i) {
                if (uint8(allowed[i]) == c) ok = true;
            }
            bytes memory symbol = abi.encodePacked("A", bytes1(uint8(c)), "B");
            if (!ok) vm.expectRevert(SwapentaTokenCreator.InvalidSymbol.selector);
            creator.create("Good", string(symbol), 1);
            if (ok) ++accepted;
        }
        assertEq(accepted, 62);
    }

    function testFuzz_create(address user, uint256 supply) public {
        vm.assume(user != address(0));
        supply = bound(supply, 1, creator.MAX_SUPPLY());
        CreatedToken token = make(user, "Fuzz", "FUZZ", supply);
        assertEq(token.totalSupply(), supply * 1e18);
        assertEq(token.balanceOf(user), supply * 1e18);
        assertEq(creator.creatorOf(address(token)), user);
    }

    function testFuzz_badSupplyIsRefused(uint256 supply) public {
        supply = bound(supply, creator.MAX_SUPPLY() + 1, type(uint256).max);
        vm.expectRevert(SwapentaTokenCreator.InvalidSupply.selector);
        creator.create("Fuzz", "FUZZ", supply);
    }

    function testFuzz_whateverIsAcceptedIsPlain(bytes calldata name) public {
        try creator.create(string(name), "FUZZ", 1) {
            assertTrue(name.length > 0 && name.length <= 32);
            for (uint256 i; i < name.length; ++i) {
                assertTrue(uint8(name[i]) >= 0x20 && uint8(name[i]) < 0x7b);
            }
        } catch {}
    }

    // Permissions

    /// Common ways to mint, take, stop or change a token. None may exist, for the creator or for anyone.
    function test_noHiddenPowers() public {
        CreatedToken token = moon(alice);
        string[24] memory powers = [
            "mint(address,uint256)",
            "mint(uint256)",
            "burn(uint256)",
            "burn(address,uint256)",
            "burnFrom(address,uint256)",
            "owner()",
            "transferOwnership(address)",
            "renounceOwnership()",
            "pause()",
            "unpause()",
            "blacklist(address)",
            "freeze(address)",
            "setFee(uint256)",
            "setTax(uint256)",
            "upgradeTo(address)",
            "upgradeToAndCall(address,bytes)",
            "initialize()",
            "initialize(address)",
            "grantRole(bytes32,address)",
            "withdraw()",
            "rescueTokens(address,uint256)",
            "setName(string)",
            "kill()",
            "implementation()"
        ];
        address[3] memory callers = [alice, address(creator), attacker];
        for (uint256 i; i < powers.length; ++i) {
            bytes memory data = abi.encodePacked(bytes4(keccak256(bytes(powers[i]))), new bytes(96));
            for (uint256 c; c < callers.length; ++c) {
                vm.startPrank(callers[c]);
                (bool onToken,) = address(token).call(data);
                (bool onCreator,) = address(creator).call(data);
                vm.stopPrank();
                assertFalse(onToken || onCreator, powers[i]);
            }
        }
        assertEq(token.totalSupply(), 1_000_000e18);
        assertEq(token.balanceOf(alice), 1_000_000e18);
    }

    function test_neitherContractAcceptsQms() public {
        CreatedToken token = moon(alice);
        vm.startPrank(alice);
        (bool plain,) = address(creator).call{value: 1}("");
        (bool withCall,) = address(creator).call{value: 1}(abi.encodeCall(creator.create, ("Paid", "PAID", 1)));
        (bool toToken,) = address(token).call{value: 1}("");
        vm.stopPrank();
        assertFalse(plain || withCall || toToken);
    }

    // Transfers and approvals

    function test_transfersMoveExactAmounts() public {
        CreatedToken token = moon(alice);
        vm.startPrank(alice);
        assertTrue(token.transfer(bob, 123));
        assertTrue(token.transfer(bob, 0));
        assertTrue(token.transfer(alice, 456)); // to oneself
        assertEq(token.balanceOf(bob), 123);
        assertEq(token.balanceOf(alice), 1_000_000e18 - 123);
        vm.expectRevert(abi.encodeWithSelector(IERC20Errors.ERC20InvalidReceiver.selector, address(0)));
        token.transfer(address(0), 1);
        vm.stopPrank();
        vm.expectRevert(abi.encodeWithSelector(IERC20Errors.ERC20InsufficientBalance.selector, bob, 123, 124));
        vm.prank(bob);
        token.transfer(alice, 124);
    }

    function test_approvalsAreRespected() public {
        CreatedToken token = moon(alice);
        vm.expectRevert(abi.encodeWithSelector(IERC20Errors.ERC20InsufficientAllowance.selector, attacker, 0, 1));
        vm.prank(attacker);
        token.transferFrom(alice, attacker, 1);

        vm.prank(alice);
        token.approve(bob, 100);
        vm.startPrank(bob);
        token.transferFrom(alice, bob, 60);
        assertEq(token.allowance(alice, bob), 40);
        vm.expectRevert(abi.encodeWithSelector(IERC20Errors.ERC20InsufficientAllowance.selector, bob, 40, 41));
        token.transferFrom(alice, bob, 41);
        vm.stopPrank();

        vm.prank(alice);
        token.approve(bob, 0);
        vm.expectRevert(abi.encodeWithSelector(IERC20Errors.ERC20InsufficientAllowance.selector, bob, 0, 1));
        vm.prank(bob);
        token.transferFrom(alice, bob, 1);
        vm.expectRevert(abi.encodeWithSelector(IERC20Errors.ERC20InvalidSpender.selector, address(0)));
        vm.prank(alice);
        token.approve(address(0), 1);
    }

    function test_theCreatorContractHasNoAllowance() public {
        CreatedToken token = moon(alice);
        assertEq(token.allowance(alice, address(creator)), 0);
        assertEq(token.allowance(alice, address(router)), 0);
    }

    function testFuzz_transfersNeverChangeTheSupply(uint256 first, uint256 second) public {
        CreatedToken token = moon(alice);
        first = bound(first, 0, 1_000_000e18);
        vm.prank(alice);
        token.transfer(bob, first);
        second = bound(second, 0, first);
        vm.prank(bob);
        token.transfer(attacker, second);
        assertEq(token.balanceOf(alice) + token.balanceOf(bob) + token.balanceOf(attacker), token.totalSupply());
        assertEq(token.totalSupply(), 1_000_000e18);
    }

    // Reentrancy

    function test_noOneIsCalledBack() public {
        SilentCreator silent = new SilentCreator();
        CreatedToken token = silent.create(creator);
        assertEq(token.balanceOf(address(silent)), 1_000e18);
        vm.prank(address(silent));
        token.transfer(alice, 10);
        vm.prank(alice);
        token.transfer(address(silent), 10);
        assertEq(silent.calls(), 0);
    }

    function test_reenteringDuringASwapGainsNothing() public {
        Reentrant bad = new Reentrant{value: 10 ether}(router, creator, address(wqms));
        CreatedToken token = bad.token();
        SwapentaPair pair = pairOf(address(token), address(wqms));
        bad.attack();
        assertEq(bad.attempts(), 1, "the callback did not run");
        assertEq(bad.routerCallsThatWorked(), 0);
        assertEq(token.totalSupply(), 1_000_000e18);
        assertEq(creator.tokenCount(address(bad)), 2);
        assertTrue(creator.tokenAt(address(bad), 0) != creator.tokenAt(address(bad), 1));
        assertSolvent(pair);
        assertRouterEmpty();
    }

    // Pools, with the same factory and router code that is live today

    function test_poolLifeAgainstAToken() public {
        CreatedToken token = moon(alice);
        vm.prank(alice);
        token.approve(address(router), type(uint256).max);
        uint256 lp = add(alice, address(token), address(tokenA), 400_000e18, 1_000e18);
        SwapentaPair pair = pairOf(address(token), address(tokenA));
        uint256 quoted = router.getAmountsOut(10e18, path(address(tokenA), address(token)))[1];
        uint256 before = token.balanceOf(bob);
        sell(bob, address(tokenA), address(token), 10e18);
        assertEq(token.balanceOf(bob) - before, quoted);
        vm.prank(bob);
        token.approve(address(router), quoted);
        assertGt(sell(bob, address(token), address(tokenA), quoted), 0);
        vm.startPrank(alice);
        pair.approve(address(router), lp);
        router.removeLiquidity(address(token), address(tokenA), lp, 1, 1, alice, block.timestamp, false);
        vm.stopPrank();
        assertSolvent(pair);
        assertRouterEmpty();
        assertEq(token.balanceOf(address(router)), 0);
        assertEq(token.balanceOf(alice) + token.balanceOf(bob) + token.balanceOf(address(pair)), token.totalSupply());
    }

    function test_poolLifeAgainstQms() public {
        CreatedToken token = moon(alice);
        vm.startPrank(alice);
        token.approve(address(router), type(uint256).max);
        (,, uint256 lp) = router.addLiquidity{value: 5 ether}(
            address(token), address(wqms), 500e18, 5 ether, 500e18, 5 ether, alice, block.timestamp
        );
        router.swapExactInput{value: 0.1 ether}(
            0.1 ether, 9e18, path(address(wqms), address(token)), alice, block.timestamp, false
        );
        uint256 before = alice.balance;
        router.swapExactInput(5e18, 1, path(address(token), address(wqms)), alice, block.timestamp, true);
        assertGt(alice.balance, before);
        SwapentaPair pair = pairOf(address(token), address(wqms));
        pair.approve(address(router), lp);
        router.removeLiquidity(address(token), address(wqms), lp, 1, 1, alice, block.timestamp, true);
        vm.stopPrank();
        assertSolvent(pair);
        assertRouterEmpty();
    }

    function test_theLargestSupplyFitsInAPool() public {
        CreatedToken token = make(alice, "Max", "MAX", creator.MAX_SUPPLY());
        vm.prank(alice);
        token.approve(address(router), type(uint256).max);
        add(alice, address(token), address(tokenA), 1e33, 1_000e18);
        assertGt(sell(bob, address(tokenA), address(token), 1e18), 0);
        assertSolvent(pairOf(address(token), address(tokenA)));
    }

    function test_oneSwapAcrossTwoCreatedTokens() public {
        CreatedToken x = moon(alice);
        CreatedToken y = make(bob, "Sun", "SUN", 1_000_000);
        vm.prank(alice);
        x.approve(address(router), type(uint256).max);
        vm.prank(bob);
        y.approve(address(router), type(uint256).max);
        add(alice, address(x), address(tokenA), 1_000e18, 1_000e18);
        add(bob, address(y), address(tokenA), 1_000e18, 1_000e18);
        vm.prank(alice);
        router.swapExactInput(1e18, 0, path(address(x), address(tokenA), address(y)), alice, block.timestamp, false);
        assertGt(y.balanceOf(alice), 0.98e18);
    }

    function test_noSecondPoolForTheSamePair() public {
        CreatedToken token = moon(alice);
        address pool = factory.createPair(address(token), address(tokenA));
        bytes memory exists = abi.encodeWithSelector(SwapentaFactory.PairExists.selector, pool);
        address[3] memory users = [alice, bob, attacker];
        for (uint256 i; i < 3; ++i) {
            vm.startPrank(users[i]);
            vm.expectRevert(exists);
            factory.createPair(address(token), address(tokenA));
            vm.expectRevert(exists);
            factory.createPair(address(tokenA), address(token));
            vm.stopPrank();
        }
        vm.prank(alice);
        token.approve(address(router), type(uint256).max);
        uint256 count = factory.allPairsLength();
        add(alice, address(token), address(tokenA), 1e18, 1e18);
        add(alice, address(tokenA), address(token), 1e18, 1e18);
        assertEq(factory.allPairsLength(), count, "adding liquidity opened another pool");
        assertEq(factory.getPair(address(tokenA), address(token)), pool);
    }

    /// Someone opens the pool first and sends the other token to it. The creator must not lose anything by it.
    function test_openingThePoolFirstGainsNothing() public {
        CreatedToken token = moon(alice);
        vm.startPrank(attacker);
        address pool = factory.createPair(address(token), address(tokenA));
        tokenA.transfer(pool, 7e18);
        vm.stopPrank();
        uint256 before = tokenA.balanceOf(alice);
        vm.prank(alice);
        token.approve(address(router), type(uint256).max);
        uint256 lp = add(alice, address(token), address(tokenA), 100e18, 100e18);
        vm.startPrank(alice);
        SwapentaPair(pool).approve(address(router), lp);
        router.removeLiquidity(address(token), address(tokenA), lp, 0, 0, alice, block.timestamp, false);
        vm.stopPrank();
        assertGe(tokenA.balanceOf(alice) + 1e4, before);
        assertEq(SwapentaPair(pool).balanceOf(attacker), 0);
    }

    function predicted(address user, uint256 count, string memory name, string memory symbol, uint256 supply)
        internal
        view
        returns (address)
    {
        bytes memory code =
            abi.encodePacked(type(CreatedToken).creationCode, abi.encode(name, symbol, supply * 1e18, user));
        return vm.computeCreate2Address(keccak256(abi.encode(user, count)), keccak256(code), address(creator));
    }
}
