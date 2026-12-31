// SPDX-License-Identifier: MIT
pragma solidity 0.8.30;

import {Test} from "forge-std/Test.sol";
import {Base} from "./Base.sol";
import {CreatedToken} from "../src/creator/CreatedToken.sol";
import {SwapentaTokenCreator} from "../src/creator/SwapentaTokenCreator.sol";
import {SwapentaRouter} from "../src/SwapentaRouter.sol";

/// Random users creating, moving, approving, pooling and trading created tokens in any order.
contract CreatorHandler is Test {
    SwapentaTokenCreator public immutable creator;
    SwapentaRouter private immutable router;
    address private immutable quote;
    address[3] private users;
    CreatedToken[] public tokens;
    mapping(CreatedToken => uint256) public born;
    uint256 public created;
    uint256 public moved;
    uint256 public swapped;

    constructor(SwapentaTokenCreator creator_, SwapentaRouter router_, address quote_, address[3] memory users_) {
        (creator, router, quote, users) = (creator_, router_, quote_, users_);
        for (uint256 i; i < 3; ++i) {
            create(i, i + 1_000);
        }
    }

    function count() external view returns (uint256) {
        return tokens.length;
    }

    function create(uint256 who, uint256 supply) public {
        if (tokens.length >= 12) return;
        supply = bound(supply, 1, creator.MAX_SUPPLY());
        address user = users[who % 3];
        vm.prank(user);
        CreatedToken token = CreatedToken(creator.create("Same Name", "SAME", supply));
        born[token] = supply * 1e18;
        tokens.push(token);
        vm.prank(user);
        token.approve(address(router), type(uint256).max);
        ++created;
    }

    function transfer(uint256 t, uint256 from, uint256 to, uint256 amount) external {
        CreatedToken token = tokens[t % tokens.length];
        address sender = users[from % 3];
        amount = bound(amount, 0, token.balanceOf(sender));
        vm.prank(sender);
        token.transfer(users[to % 3], amount);
        ++moved;
    }

    function transferFrom(uint256 t, uint256 from, uint256 by, uint256 allowed, uint256 amount) external {
        CreatedToken token = tokens[t % tokens.length];
        (address holder, address spender) = (users[from % 3], users[by % 3]);
        if (holder == spender) return;
        vm.prank(holder);
        token.approve(spender, allowed);
        vm.prank(spender);
        try token.transferFrom(holder, spender, amount) {
            assertLe(amount, allowed);
            ++moved;
        } catch {}
    }

    function pool(uint256 t, uint256 who, uint256 x, uint256 y) external {
        CreatedToken token = tokens[t % tokens.length];
        address user = users[who % 3];
        x = bound(x, 0, token.balanceOf(user));
        y = bound(y, 1e6, 1e24);
        vm.startPrank(user);
        token.approve(address(router), type(uint256).max);
        try router.addLiquidity(address(token), quote, x, y, 0, 0, user, block.timestamp) {} catch {}
        vm.stopPrank();
    }

    function swap(uint256 t, uint256 who, bool buy, uint256 amount) external {
        CreatedToken token = tokens[t % tokens.length];
        address user = users[who % 3];
        address[] memory p = new address[](2);
        (p[0], p[1]) = buy ? (quote, address(token)) : (address(token), quote);
        amount = buy ? bound(amount, 1e6, 1e24) : bound(amount, 0, token.balanceOf(user));
        vm.startPrank(user);
        token.approve(address(router), type(uint256).max);
        try router.swapExactInput(amount, 0, p, user, block.timestamp, false) {
            ++swapped;
        } catch {}
        vm.stopPrank();
    }
}

contract TokenCreatorInvariants is Base {
    CreatorHandler internal handler;
    SwapentaTokenCreator internal creator;

    function setUp() public override {
        super.setUp();
        creator = new SwapentaTokenCreator();
        handler = new CreatorHandler(creator, router, address(tokenA), [alice, bob, attacker]);
        targetContract(address(handler));
    }

    function invariant_supplyNeverChanges() public view {
        for (uint256 i; i < handler.count(); ++i) {
            CreatedToken token = handler.tokens(i);
            assertEq(token.totalSupply(), handler.born(token));
        }
    }

    function invariant_everyUnitIsAccountedFor() public view {
        for (uint256 i; i < handler.count(); ++i) {
            CreatedToken token = handler.tokens(i);
            uint256 held = token.balanceOf(alice) + token.balanceOf(bob) + token.balanceOf(attacker);
            address pair = factory.getPair(address(token), address(tokenA));
            if (pair != address(0)) held += token.balanceOf(pair);
            assertEq(held, token.totalSupply());
        }
    }

    function invariant_theRecordIsComplete() public view {
        assertEq(creator.tokenCount(alice) + creator.tokenCount(bob) + creator.tokenCount(attacker), handler.created());
        for (uint256 i; i < handler.count(); ++i) {
            assertTrue(creator.isCreated(address(handler.tokens(i))));
        }
        assertEq(address(creator).balance, 0);
    }

    /// The runs above ignore trades that fail, so this shows that the handler's trades can succeed.
    function test_theHandlerReallyTrades() public {
        handler.pool(0, 0, 100e18, 100e18);
        handler.swap(0, 1, true, 1e18);
        handler.swap(0, 1, false, 1e17);
        assertEq(handler.swapped(), 2);
    }

    function afterInvariant() public view {
        assertGt(handler.moved(), 0, "the run did nothing");
    }
}
