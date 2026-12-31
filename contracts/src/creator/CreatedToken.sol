// SPDX-License-Identifier: MIT
pragma solidity 0.8.30;

import {ERC20} from "@openzeppelin/contracts/token/ERC20/ERC20.sol";

/// @title A test token made by a user with Swapenta Token Creator
/// @notice The whole supply is minted once, to its creator. There is no owner, and nothing here can mint, burn, pause,
///         tax, block or upgrade. It has no value and Swapenta has not reviewed it.
/// @dev OpenZeppelin's ERC-20 with nothing added. It has no immutable values, so every token has the same runtime code.
contract CreatedToken is ERC20 {
    constructor(string memory name_, string memory symbol_, uint256 units, address creator) ERC20(name_, symbol_) {
        _mint(creator, units);
    }
}
