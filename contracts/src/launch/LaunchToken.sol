// SPDX-License-Identifier: MIT
pragma solidity 0.8.30;

import {ERC20} from "@openzeppelin/contracts/token/ERC20/ERC20.sol";
import {ISwapentaFactory} from "../interfaces/ISwapentaFactory.sol";

/// @title A test token sold on a bonding curve first
/// @notice One supply, minted once to the curve. No owner, and no function to mint, freeze, block, tax or take.
/// @dev Two rules beyond ERC-20, the same for everyone:
///      1. Until the curve itself has filled the QMS pool, nobody can send tokens to that one pool. Without it, someone
///         could open the pool early at a false price and take part of the money when the token moves. The rule ends by
///         itself with that transfer and never returns.
///      2. Tokens sent by mistake to this contract or to the curve would be lost, so such a transfer is refused. Selling
///         on the curve goes through `sell`.
contract LaunchToken is ERC20 {
    address public immutable curve;
    ISwapentaFactory public immutable factory;
    address public immutable wqms;
    /// @notice True for good once the curve has filled the pool.
    bool public poolOpen;

    error PoolNotOpenYet();
    error WouldBeLost();

    constructor(string memory name_, string memory symbol_, uint256 supply, ISwapentaFactory factory_, address wqms_)
        ERC20(name_, symbol_)
    {
        (curve, factory, wqms) = (msg.sender, factory_, wqms_);
        _mint(msg.sender, supply);
    }

    function _update(address from, address to, uint256 value) internal override {
        if (from != address(0)) {
            // Both rules look at who is calling. `from` proves nothing: ERC-20 lets anyone move zero tokens from anyone.
            if (to == address(this) || (to == curve && msg.sender != curve)) revert WouldBeLost();
            if (!poolOpen && to == factory.getPair(address(this), wqms)) {
                if (msg.sender != curve) revert PoolNotOpenYet();
                poolOpen = true;
            }
        }
        super._update(from, to, value);
    }
}
