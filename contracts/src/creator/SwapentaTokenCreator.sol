// SPDX-License-Identifier: MIT
pragma solidity 0.8.30;

import {CreatedToken} from "./CreatedToken.sol";

/// @title Swapenta token creator
/// @notice Lets anyone create a fixed supply ERC-20 for trying Swapenta on a test network. It charges nothing.
/// @dev No owner, no settings, no upgrade, and no way to hold or move funds. For test networks only.
contract SwapentaTokenCreator {
    /// @notice The largest supply, in whole tokens. With 18 decimals this is 1e33 units, below the uint112 limit of a pool.
    uint256 public constant MAX_SUPPLY = 1e15;

    /// @notice Who created a token here. Zero for every other address.
    mapping(address token => address creator) public creatorOf;
    mapping(address creator => address[] tokens) private _tokensOf;

    event TokenCreated(address indexed token, address indexed creator, string name, string symbol, uint256 supply);

    error InvalidName();
    error InvalidSymbol();
    error InvalidSupply();

    /// @notice Creates a token and sends its whole supply to the caller.
    /// @param name 1 to 32 English letters and digits, with single spaces between words.
    /// @param symbol 2 to 10 English letters and digits.
    /// @param supply Whole tokens, from 1 to MAX_SUPPLY. It can never change.
    function create(string calldata name, string calldata symbol, uint256 supply) external returns (address token) {
        if (!_isPlain(bytes(name), 1, 32, true)) revert InvalidName();
        if (!_isPlain(bytes(symbol), 2, 10, false)) revert InvalidSymbol();
        if (supply == 0 || supply > MAX_SUPPLY) revert InvalidSupply();

        // The address depends on the caller and their own count, never on what other people create in between.
        bytes32 salt = keccak256(abi.encode(msg.sender, _tokensOf[msg.sender].length));
        token = address(new CreatedToken{salt: salt}(name, symbol, supply * 1e18, msg.sender));

        creatorOf[token] = msg.sender;
        _tokensOf[msg.sender].push(token);
        emit TokenCreated(token, msg.sender, name, symbol, supply);
    }

    /// @notice Whether a token was created here. It says nothing about whether the token is worth anything.
    function isCreated(address token) external view returns (bool) {
        return creatorOf[token] != address(0);
    }

    function tokenCount(address creator) external view returns (uint256) {
        return _tokensOf[creator].length;
    }

    function tokenAt(address creator, uint256 index) external view returns (address) {
        return _tokensOf[creator][index];
    }

    /// @dev Only plain characters, so a name cannot hide text or imitate another with a foreign letter.
    function _isPlain(bytes calldata text, uint256 min, uint256 max, bool spaces) private pure returns (bool) {
        if (text.length < min || text.length > max) return false;
        bool afterSpace = true; // refuses a space at the start or two together
        for (uint256 i; i < text.length; ++i) {
            bytes1 c = text[i];
            if (c == " ") {
                if (!spaces || afterSpace) return false;
                afterSpace = true;
            } else {
                if (!((c >= "0" && c <= "9") || (c >= "A" && c <= "Z") || (c >= "a" && c <= "z"))) return false;
                afterSpace = false;
            }
        }
        return !afterSpace; // and one at the end
    }
}
