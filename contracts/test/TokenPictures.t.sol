// SPDX-License-Identifier: MIT
pragma solidity 0.8.30;

import {CurveBase} from "./Curve.t.sol";
import {CreatedToken} from "../src/creator/CreatedToken.sol";
import {SwapentaTokenCreator} from "../src/creator/SwapentaTokenCreator.sol";
import {ITokenCreator, SwapentaTokenPictures} from "../src/creator/SwapentaTokenPictures.sol";

contract TokenPicturesTest is CurveBase {
    SwapentaTokenCreator internal creator;
    SwapentaTokenPictures internal pictures;
    address internal moon;

    event PictureSet(address indexed token, address indexed creator, bytes32 hash);
    event PictureRemoved(address indexed token, address indexed creator);

    function setUp() public override {
        super.setUp();
        creator = new SwapentaTokenCreator();

        pictures = new SwapentaTokenPictures(ITokenCreator(address(creator)), ITokenCreator(address(curve)));
        vm.prank(alice);
        moon = creator.create("Moon Coin", "MOON", 1_000);
    }

    function jpeg(uint256 size, bytes1 fill) internal pure returns (bytes memory data) {
        data = new bytes(size);
        for (uint256 i; i < size; ++i) {
            data[i] = fill;
        }
        (data[0], data[1], data[2]) = (0xff, 0xd8, 0xff);
        (data[size - 2], data[size - 1]) = (0xff, 0xd9);
    }

    function test_theCreatorSetsReplacesAndRemoves() public {
        assertEq(pictures.pictureOf(moon).length, 0);
        bytes memory first = jpeg(4096, 0x11);
        vm.expectEmit(address(pictures));
        emit PictureSet(moon, alice, keccak256(first));
        vm.startPrank(alice);
        pictures.set(moon, first);
        assertEq(pictures.pictureOf(moon), first);

        bytes memory shorter = jpeg(700, 0x22); // nothing of the longer one may remain
        pictures.set(moon, shorter);
        assertEq(pictures.pictureOf(moon), shorter);

        vm.expectEmit(address(pictures));
        emit PictureRemoved(moon, alice);
        pictures.remove(moon);
        assertEq(pictures.pictureOf(moon).length, 0);
        vm.expectRevert(SwapentaTokenPictures.NoPicture.selector);
        pictures.remove(moon);
    }

    function test_nobodyElseCan() public {
        vm.prank(alice);
        CreatedToken(moon).transfer(bob, 1_000e18); // holding every token gives no right to the picture
        vm.startPrank(bob);
        vm.expectRevert(SwapentaTokenPictures.NotCreator.selector);
        pictures.set(moon, jpeg(100, 0));
        vm.expectRevert(SwapentaTokenPictures.NotCreator.selector);
        pictures.remove(moon);
        vm.expectRevert(SwapentaTokenPictures.NotCreator.selector);
        pictures.set(address(0xBEEF), jpeg(100, 0)); // not made by Token Creator
        vm.expectRevert(SwapentaTokenPictures.NotCreator.selector);
        pictures.set(address(0), jpeg(100, 0));
    }

    function test_worksForTokensOfBothCreators() public {
        address sun = launch(bob, "Sun Coin");
        vm.prank(bob);
        pictures.set(sun, jpeg(200, 0x02));
        assertEq(pictures.pictureOf(sun), jpeg(200, 0x02));
        vm.prank(alice);
        vm.expectRevert(SwapentaTokenPictures.NotCreator.selector);
        pictures.set(sun, jpeg(100, 0));
        vm.prank(bob);
        vm.expectRevert(SwapentaTokenPictures.NotCreator.selector);
        pictures.set(moon, jpeg(100, 0));
    }

    /// Unknown tokens have the zero address as creator. A caller at that address must be refused as well.
    function test_theZeroAddressIsNobody() public {
        address sun = launch(bob, "Sun Coin");
        address[3] memory tokens = [moon, sun, address(0xBEEF)];
        for (uint256 i; i < 3; ++i) {
            vm.startPrank(address(0));
            vm.expectRevert(SwapentaTokenPictures.NotCreator.selector);
            pictures.set(tokens[i], jpeg(100, 0));
            vm.expectRevert(SwapentaTokenPictures.NotCreator.selector);
            pictures.remove(tokens[i]);
            vm.stopPrank();
        }
    }

    function test_eachTokenKeepsItsOwnPicture() public {
        vm.prank(bob);
        address sun = creator.create("Sun Coin", "SUN", 1_000);
        vm.prank(alice);
        pictures.set(moon, jpeg(100, 0x01));
        vm.prank(bob);
        pictures.set(sun, jpeg(200, 0x02));
        vm.prank(alice);
        pictures.remove(moon);
        assertEq(pictures.pictureOf(sun), jpeg(200, 0x02));
    }

    function test_refusesWhatIsNotASmallJpeg() public {
        vm.startPrank(alice);
        vm.expectRevert(SwapentaTokenPictures.TooLarge.selector);
        pictures.set(moon, jpeg(4097, 0));
        bytes[6] memory wrong = [
            bytes(""),
            hex"ffd8ff",
            bytes("<svg xmlns='http://www.w3.org/2000/svg'><script>x</script></svg>"),
            hex"89504e470d0a1a0a0000000d49484452ffd9",
            hex"ffd8ffe000104a464946",
            bytes("GIF89a........")
        ];
        for (uint256 i; i < wrong.length; ++i) {
            vm.expectRevert(SwapentaTokenPictures.NotJpeg.selector);
            pictures.set(moon, wrong[i]);
        }
        pictures.set(moon, hex"ffd8ffd9"); // the smallest that passes; the app refuses to draw it
    }

    function test_neverHoldsFunds() public {
        vm.deal(alice, 1 ether);
        vm.startPrank(alice);
        (bool plain,) = address(pictures).call{value: 1}("");
        (bool withCall,) = address(pictures).call{value: 1}(abi.encodeCall(pictures.set, (moon, jpeg(100, 0))));
        assertFalse(plain || withCall);
    }

    function testFuzz_storesExactlyWhatWasSent(uint256 size, bytes1 fill) public {
        size = bound(size, 5, 4096);
        bytes memory data = jpeg(size, fill);
        vm.prank(alice);
        pictures.set(moon, data);
        assertEq(pictures.pictureOf(moon), data);
        assertEq(CreatedToken(moon).totalSupply(), 1_000e18);
    }

    function testFuzz_onlyTheCreatorPasses(address who) public {
        vm.assume(who != alice);
        vm.prank(who);
        vm.expectRevert(SwapentaTokenPictures.NotCreator.selector);
        pictures.set(moon, jpeg(100, 0));
    }
}
