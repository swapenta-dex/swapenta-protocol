// SPDX-License-Identifier: MIT
pragma solidity 0.8.30;

import {IERC20} from "@openzeppelin/contracts/token/ERC20/IERC20.sol";
import {SafeERC20} from "@openzeppelin/contracts/token/ERC20/utils/SafeERC20.sol";
import {Address} from "@openzeppelin/contracts/utils/Address.sol";
import {Math} from "@openzeppelin/contracts/utils/math/Math.sol";
import {ReentrancyGuard} from "@openzeppelin/contracts/utils/ReentrancyGuard.sol";
import {ISwapentaFactory} from "../interfaces/ISwapentaFactory.sol";
import {IWQMS} from "../interfaces/IWQMS.sol";
import {SwapentaPair} from "../SwapentaPair.sol";
import {IPriceSource} from "./IPriceSource.sol";
import {LaunchToken} from "./LaunchToken.sol";

/// @title Swapenta bonding curve
/// @notice Every token starts here with a low price. Buying raises it and selling lowers it, along one formula. When the
///         QMS held for a token reaches its goal, all of that QMS and the unsold tokens move to a normal Swapenta pool,
///         and that liquidity is locked forever.
/// @dev Price formula: x * y = k, with x = goal / 3 + reserve and y = virtual tokens - sold. The constants make the pool
///      open at the curve's last price. No owner, no pause, no upgrade and no way to change a rule or a goal. The
///      treasury can receive fees and nothing else. For test networks only, and not independently audited.
contract SwapentaCurve is ReentrancyGuard {
    using SafeERC20 for IERC20;
    using Math for uint256;

    uint256 public constant SUPPLY = 1_000_000_000e18;
    /// @notice Sold on the curve. The other 200 million wait for the pool.
    uint256 public constant FOR_SALE = 800_000_000e18;
    /// @dev Four thirds of FOR_SALE. With goal / 3 beside it, the curve ends where 200 million tokens match the goal.
    uint256 public constant VIRTUAL_TOKENS = (FOR_SALE * 4) / 3;
    uint256 public constant FEE_BPS = 30;
    uint256 private constant BPS = 10_000;
    uint16 public constant ENDING = 0x5555;
    address public constant LOCKED = 0x000000000000000000000000000000000000dEaD;
    uint256 public constant MAX_PRICE_AGE = 1 hours;
    uint256 private constant MIN_GOAL = 1e18;
    uint256 private constant MAX_GOAL = 1e28;

    ISwapentaFactory public immutable factory;
    IWQMS public immutable wqms;
    IPriceSource public immutable priceSource;
    /// @notice The goal in dollars, with 18 decimals. Turned into QMS once for each token, when it is created.
    uint256 public immutable goalUsd;

    struct Curve {
        address creator;
        bool moved;
        /// QMS at which the token moves to the pool. It never changes.
        uint128 goal;
        /// QMS held for this token now: buys minus sells, without fees.
        uint128 reserve;
        /// Tokens in the hands of buyers.
        uint128 sold;
    }

    mapping(address token => Curve) public curves;
    mapping(address creator => address[] tokens) private _tokensOf;
    /// @notice Fees waiting for the treasury. Never part of any reserve.
    uint256 public fees;

    event Created(
        address indexed token, address indexed creator, address pool, string name, string symbol, uint256 goal
    );
    event Bought(address indexed token, address indexed buyer, uint256 qmsPaid, uint256 fee, uint256 tokens);
    event Sold(address indexed token, address indexed seller, uint256 tokens, uint256 qmsReceived, uint256 fee);
    event Moved(address indexed token, address indexed pool, uint256 qms, uint256 tokens);

    error InvalidName();
    error InvalidSymbol();
    error WrongEnding();
    error BadPrice();
    error Unknown();
    error AlreadyMoved();
    error Expired();
    error TooLittle();
    error InvalidSetting();
    error PoolNotEmpty();

    constructor(ISwapentaFactory factory_, IWQMS wqms_, IPriceSource priceSource_, uint256 goalUsd_) {
        if (address(factory_).code.length == 0 || address(wqms_).code.length == 0) revert InvalidSetting();
        (factory, wqms, priceSource, goalUsd) = (factory_, wqms_, priceSource_, goalUsd_);
        currentGoal(); // refuses a goal or a price that no token could use
    }

    /// @notice Creates a token. The caller receives none, and pays only the network fee.
    function create(string calldata name, string calldata symbol, uint96 nonce)
        external
        nonReentrant
        returns (address token)
    {
        if (!_isPlain(bytes(name), 1, 32, true)) revert InvalidName();
        if (!_isPlain(bytes(symbol), 2, 10, false)) revert InvalidSymbol();
        uint256 goal = currentGoal();
        bytes32 salt = bytes32(abi.encodePacked(msg.sender, nonce));
        token = address(new LaunchToken{salt: salt}(name, symbol, SUPPLY, factory, address(wqms)));
        if (uint16(uint160(token)) != ENDING) revert WrongEnding();
        curves[token] = Curve(msg.sender, false, uint128(goal), 0, 0);
        _tokensOf[msg.sender].push(token);
        address pool = factory.createPair(token, address(wqms)); // empty, and the token keeps it empty until the move
        emit Created(token, msg.sender, pool, name, symbol, goal);
    }

    /// @notice Buys with all the QMS sent. The purchase that reaches the goal pays only what is missing, gets the rest
    ///         back, and moves the token to its pool.
    /// @param minTokens The fewest tokens for the whole amount. A purchase that is cut short is held to the same price.
    function buy(address token, uint256 minTokens, uint256 deadline)
        external
        payable
        nonReentrant
        returns (uint256 tokens)
    {
        Curve storage c = _open(token, deadline);
        uint256 cost = msg.value;
        uint256 fee = cost.mulDiv(FEE_BPS, BPS, Math.Rounding.Ceil);
        uint256 net = cost - fee;
        uint256 missing = c.goal - c.reserve;
        if (net > missing) {
            net = missing;
            cost = missing.mulDiv(BPS, BPS - FEE_BPS, Math.Rounding.Ceil);
            fee = cost - missing;
        }
        (uint256 x, uint256 y) = _state(c);
        tokens = y.mulDiv(net, x + net);
        if (tokens == 0 || tokens * msg.value < minTokens * cost) revert TooLittle();

        c.reserve += uint128(net);
        c.sold += uint128(tokens);
        fees += fee;
        emit Bought(token, msg.sender, cost, fee, tokens);
        IERC20(token).safeTransfer(msg.sender, tokens);
        // A crumb left over could make every later purchase fail on rounding, and the move with it. So the last millionth
        // of the goal is not waited for.
        if (missing - net <= c.goal / 1e6) _move(token, c);
        if (msg.value > cost) Address.sendValue(payable(msg.sender), msg.value - cost);
    }

    /// @notice Sells back to the curve. Always possible until the token moves; after that the pool buys them.
    function sell(address token, uint256 tokens, uint256 minQms, uint256 deadline)
        external
        nonReentrant
        returns (uint256 qms)
    {
        Curve storage c = _open(token, deadline);
        (uint256 x, uint256 y) = _state(c);
        uint256 gross = x.mulDiv(tokens, y + tokens);
        uint256 fee = gross.mulDiv(FEE_BPS, BPS, Math.Rounding.Ceil);
        qms = gross - fee;
        if (qms == 0 || qms < minQms) revert TooLittle();

        c.reserve -= uint128(gross);
        c.sold -= uint128(tokens);
        fees += fee;
        emit Sold(token, msg.sender, tokens, qms, fee);
        IERC20(token).safeTransferFrom(msg.sender, address(this), tokens);
        Address.sendValue(payable(msg.sender), qms);
    }

    /// @notice Sends the fees to the treasury of the Swapenta factory. Anyone may call it.
    function collectFees() external nonReentrant returns (uint256 amount) {
        amount = fees;
        fees = 0;
        Address.sendValue(payable(factory.treasury()), amount);
    }

    /// @notice The goal in QMS that a token created now would get.
    function currentGoal() public view returns (uint256 goal) {
        (uint256 usd, uint256 updatedAt) = priceSource.usdPerQms();
        if (usd == 0 || updatedAt > block.timestamp || block.timestamp - updatedAt > MAX_PRICE_AGE) revert BadPrice();
        goal = goalUsd.mulDiv(1e18, usd);
        if (goal < MIN_GOAL || goal > MAX_GOAL) revert BadPrice();
    }

    /// @notice Who created a token here. Zero for every other address. It gives no power over the token.
    function creatorOf(address token) external view returns (address) {
        return curves[token].creator;
    }

    /// @notice Whether a token was created here. It says nothing about whether the token is worth anything.
    function isCreated(address token) external view returns (bool) {
        return curves[token].creator != address(0);
    }

    function tokenCount(address creator) external view returns (uint256) {
        return _tokensOf[creator].length;
    }

    function tokenAt(address creator, uint256 index) external view returns (address) {
        return _tokensOf[creator][index];
    }

    /// @notice QMS for one whole token, with 18 decimals.
    function price(address token) external view returns (uint256) {
        (uint256 x, uint256 y) = _state(curves[token]);
        return x.mulDiv(1e18, y);
    }

    function initCodeHash(string calldata name, string calldata symbol) external view returns (bytes32) {
        return keccak256(
            abi.encodePacked(type(LaunchToken).creationCode, abi.encode(name, symbol, SUPPLY, factory, address(wqms)))
        );
    }

    function _open(address token, uint256 deadline) private view returns (Curve storage c) {
        c = curves[token];
        if (c.creator == address(0)) revert Unknown();
        if (c.moved) revert AlreadyMoved();
        if (block.timestamp > deadline) revert Expired();
    }

    /// @dev Rounded up, so that no path of trades can sell more than FOR_SALE before the goal.
    function _state(Curve storage c) private view returns (uint256 x, uint256 y) {
        x = uint256(c.goal).ceilDiv(3) + c.reserve;
        y = VIRTUAL_TOKENS - c.sold;
    }

    /// @dev Runs once for each token, inside the purchase that reaches the goal. If any step failed, that purchase would
    ///      fail with it, and everyone could still sell on the curve.
    function _move(address token, Curve storage c) private {
        c.moved = true;
        uint256 qms = c.reserve;
        uint256 tokens = SUPPLY - c.sold;
        c.reserve = 0;
        SwapentaPair pool = SwapentaPair(factory.getPair(token, address(wqms)));
        emit Moved(token, address(pool), qms, tokens);
        wqms.deposit{value: qms}();
        IERC20(address(wqms)).safeTransfer(address(pool), qms);
        IERC20(token).safeTransfer(address(pool), tokens);
        uint256 shares = pool.mint(LOCKED);
        // The token's own rule already keeps the pool empty. This proves it: every share is locked, or nothing moves.
        if (shares + pool.MINIMUM_LIQUIDITY() != pool.totalSupply()) revert PoolNotEmpty();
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
