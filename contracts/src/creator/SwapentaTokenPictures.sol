// SPDX-License-Identifier: MIT
pragma solidity 0.8.30;

import {SwapentaTokenCreator} from "./SwapentaTokenCreator.sol";

/// @title Pictures for tokens made with Swapenta Token Creator
/// @notice The wallet that created a token can give it one small JPEG, replace it or remove it. Nobody else can.
/// @dev No owner, no settings, no upgrade, and no way to hold or move funds. It never touches the token. A picture says
///      nothing about a token: it is not reviewed, and it may copy another one. For test networks only.
contract SwapentaTokenPictures {
    /// @notice The largest picture, in bytes. It is an icon, not a photo.
    uint256 public constant MAX_BYTES = 4096;

    /// @notice The contract that knows who created each token.
    SwapentaTokenCreator public immutable creator;
    mapping(address token => bytes jpeg) private _pictures;

    event PictureSet(address indexed token, address indexed creator, bytes32 hash);
    event PictureRemoved(address indexed token, address indexed creator);

    error NotCreator();
    error NotJpeg();
    error TooLarge();
    error NoPicture();

    constructor(SwapentaTokenCreator creator_) {
        creator = creator_;
    }

    /// @notice Sets or replaces the picture of a token that the caller created.
    /// @dev Only the first and last marker are checked. An app must still check the size before it draws the picture.
    function set(address token, bytes calldata jpeg) external {
        _onlyCreator(token);
        uint256 size = jpeg.length;
        if (size > MAX_BYTES) revert TooLarge();
        if (size < 4 || bytes3(jpeg[:3]) != 0xffd8ff || bytes2(jpeg[size - 2:]) != 0xffd9) revert NotJpeg();
        _pictures[token] = jpeg;
        emit PictureSet(token, msg.sender, keccak256(jpeg));
    }

    /// @notice Removes it from this contract's storage. Earlier transactions stay in the history of the network.
    function remove(address token) external {
        _onlyCreator(token);
        if (_pictures[token].length == 0) revert NoPicture();
        delete _pictures[token];
        emit PictureRemoved(token, msg.sender);
    }

    /// @notice The picture of a token, or nothing.
    function pictureOf(address token) external view returns (bytes memory) {
        return _pictures[token];
    }

    function _onlyCreator(address token) private view {
        if (creator.creatorOf(token) != msg.sender) revert NotCreator();
    }
}
