// SPDX-License-Identifier: MIT
pragma solidity 0.8.30;

import {ERC20} from "@openzeppelin/contracts/token/ERC20/ERC20.sol";
import {ERC20Permit} from "@openzeppelin/contracts/token/ERC20/extensions/ERC20Permit.sol";

/// @title Swapenta LP token
/// @notice A share of one pool. Each pair inherits this contract, so only the pair's own logic can mint or burn.
abstract contract SwapentaLPToken is ERC20, ERC20Permit {
    constructor() ERC20("Swapenta LP", "SWPT-LP") ERC20Permit("Swapenta LP") {}
}
