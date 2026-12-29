// SPDX-License-Identifier: MIT
pragma solidity 0.8.30;

import {Base} from "./Base.sol";
import {SwapentaPair} from "../src/SwapentaPair.sol";

contract TokensAndPermitTest is Base {
    function testFuzz_wqmsStaysFullyBacked(uint96 deposit, uint96 withdrawal) public {
        vm.deal(alice, deposit);
        vm.startPrank(alice);
        wqms.deposit{value: deposit}();
        withdrawal = uint96(bound(withdrawal, 0, deposit));
        wqms.withdraw(withdrawal);
        vm.stopPrank();
        assertEq(alice.balance, withdrawal);
        assertEq(address(wqms).balance, wqms.totalSupply());
    }

    function test_wqmsReceiveWrapsAndOverdrawFails() public {
        vm.startPrank(alice);
        (bool ok,) = address(wqms).call{value: 1 ether}("");
        assertTrue(ok);
        assertEq(wqms.balanceOf(alice), 1 ether);
        vm.expectRevert();
        wqms.withdraw(2 ether);
    }

    function test_lpPermitIsBoundToSignerAndSingleUse() public {
        (address signer, uint256 key) = makeAddrAndKey("signer");
        add(alice, address(tokenA), address(tokenB), 1e18, 1e18);
        SwapentaPair pair = pairOf(address(tokenA), address(tokenB));
        bytes32 typehash =
            keccak256("Permit(address owner,address spender,uint256 value,uint256 nonce,uint256 deadline)");
        bytes32 digest = keccak256(
            abi.encodePacked(
                hex"1901", pair.DOMAIN_SEPARATOR(), keccak256(abi.encode(typehash, signer, bob, 5, 0, block.timestamp))
            )
        );
        (uint8 v, bytes32 r, bytes32 s) = vm.sign(key, digest);
        pair.permit(signer, bob, 5, block.timestamp, v, r, s);
        assertEq(pair.allowance(signer, bob), 5);
        vm.expectRevert();
        pair.permit(signer, bob, 5, block.timestamp, v, r, s);
    }
}
