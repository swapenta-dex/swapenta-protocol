// SPDX-License-Identifier: MIT
pragma solidity 0.8.30;

import {IERC20} from "@openzeppelin/contracts/token/ERC20/IERC20.sol";
import {SafeERC20} from "@openzeppelin/contracts/token/ERC20/utils/SafeERC20.sol";
import {ReentrancyGuard} from "@openzeppelin/contracts/utils/ReentrancyGuard.sol";
import {Math} from "@openzeppelin/contracts/utils/math/Math.sol";
import {SafeCast} from "@openzeppelin/contracts/utils/math/SafeCast.sol";
import {SwapentaLPToken} from "./SwapentaLPToken.sol";
import {ISwapentaFactory} from "./interfaces/ISwapentaFactory.sol";
import {SwapentaMath} from "./libraries/SwapentaMath.sol";

/// @title Swapenta pair
/// @notice One constant-product pool. Callers send tokens first and then call `mint`, `burn` or `swap` in the same
///         transaction. Tokens left here between transactions can be claimed by anyone, so users go through the router.
/// @dev The pool never trusts a caller's stated amount: it measures what arrived above `reserve + protocolFee`.
///      State is always written before tokens leave. There is no owner, no pause and no upgrade path.
///      Spot reserves can be moved within one transaction and must not be used as a price oracle.
///      Tokens whose balances shrink by themselves (negative rebases) are not supported.
contract SwapentaPair is SwapentaLPToken, ReentrancyGuard {
    using SafeERC20 for IERC20;
    using SafeCast for uint256;

    /// @notice Shares locked forever on the first deposit, which makes inflating the share price uneconomic.
    uint256 public constant MINIMUM_LIQUIDITY = 1_000;
    address public constant LOCKED_SHARES = 0x000000000000000000000000000000000000dEaD;

    ISwapentaFactory public immutable factory;
    address public immutable token0;
    address public immutable token1;

    uint112 private _reserve0;
    uint112 private _reserve1;

    /// @notice Treasury fees held here but excluded from the reserves.
    uint256 public protocolFee0;
    uint256 public protocolFee1;

    event Mint(address indexed sender, address indexed to, uint256 amount0, uint256 amount1, uint256 liquidity);
    event Burn(address indexed sender, address indexed to, uint256 amount0, uint256 amount1, uint256 liquidity);
    event Swap(
        address indexed sender,
        address indexed to,
        address indexed tokenIn,
        uint256 amountIn,
        uint256 amountOut,
        uint256 protocolFee
    );
    event Sync(uint112 reserve0, uint112 reserve1);
    event ProtocolFeeCollected(address indexed token, address indexed treasury, uint256 amount);

    error InvalidToken();
    error InvalidRecipient();
    error InsufficientLiquidityMinted();
    error InsufficientLiquidityBurned();

    constructor(address token0_, address token1_) {
        factory = ISwapentaFactory(msg.sender);
        token0 = token0_;
        token1 = token1_;
    }

    function getReserves() external view returns (uint112 reserve0, uint112 reserve1) {
        return (_reserve0, _reserve1);
    }

    /// @notice Mints shares for the tokens that arrived. Any amount beyond the pool's ratio is a gift to the pool.
    function mint(address to) external nonReentrant returns (uint256 liquidity) {
        (uint256 reserve0, uint256 reserve1) = (_reserve0, _reserve1);
        uint256 amount0 = _received(token0, reserve0, protocolFee0);
        uint256 amount1 = _received(token1, reserve1, protocolFee1);

        uint256 supply = totalSupply();
        if (supply == 0) {
            uint256 total = Math.sqrt(amount0 * amount1);
            if (total <= MINIMUM_LIQUIDITY) revert InsufficientLiquidityMinted();
            liquidity = total - MINIMUM_LIQUIDITY;
            _mint(LOCKED_SHARES, MINIMUM_LIQUIDITY);
        } else {
            liquidity = Math.min((amount0 * supply) / reserve0, (amount1 * supply) / reserve1);
            if (liquidity == 0) revert InsufficientLiquidityMinted();
        }

        _mint(to, liquidity);
        _setReserves(reserve0 + amount0, reserve1 + amount1);
        emit Mint(msg.sender, to, amount0, amount1, liquidity);
    }

    /// @notice Redeems the shares that were sent to this contract. Nothing and nobody can disable this.
    function burn(address to) external nonReentrant returns (uint256 amount0, uint256 amount1) {
        if (to == address(this)) revert InvalidRecipient();
        (uint256 reserve0, uint256 reserve1) = (_reserve0, _reserve1);
        uint256 liquidity = balanceOf(address(this));
        uint256 supply = totalSupply();
        if (liquidity == 0) revert InsufficientLiquidityBurned();

        amount0 = (liquidity * reserve0) / supply;
        amount1 = (liquidity * reserve1) / supply;
        if (amount0 == 0 || amount1 == 0) revert InsufficientLiquidityBurned();

        _burn(address(this), liquidity);
        _setReserves(reserve0 - amount0, reserve1 - amount1);
        emit Burn(msg.sender, to, amount0, amount1, liquidity);

        IERC20(token0).safeTransfer(to, amount0);
        IERC20(token1).safeTransfer(to, amount1);
    }

    /// @notice Sells whatever amount of `tokenIn` arrived. It enforces no minimum output: the router does that.
    function swap(address tokenIn, address to) external nonReentrant returns (uint256 amountOut) {
        bool zeroForOne = tokenIn == token0;
        if (!zeroForOne && tokenIn != token1) revert InvalidToken();
        if (to == address(this)) revert InvalidRecipient();

        (uint256 reserve0, uint256 reserve1) = (_reserve0, _reserve1);
        (uint256 reserveIn, uint256 reserveOut) = zeroForOne ? (reserve0, reserve1) : (reserve1, reserve0);
        uint256 amountIn = _received(tokenIn, reserveIn, zeroForOne ? protocolFee0 : protocolFee1);

        amountOut = SwapentaMath.getAmountOut(amountIn, reserveIn, reserveOut);
        if (amountOut == 0) revert SwapentaMath.InsufficientOutput();

        uint256 fee = (amountIn * SwapentaMath.PROTOCOL_FEE_BPS) / SwapentaMath.BPS;
        uint256 newReserveIn = reserveIn + amountIn - fee;
        uint256 newReserveOut = reserveOut - amountOut;
        if (zeroForOne) {
            protocolFee0 += fee;
            _setReserves(newReserveIn, newReserveOut);
        } else {
            protocolFee1 += fee;
            _setReserves(newReserveOut, newReserveIn);
        }
        emit Swap(msg.sender, to, tokenIn, amountIn, amountOut, fee);

        IERC20(zeroForOne ? token1 : token0).safeTransfer(to, amountOut);
    }

    /// @notice Sends accrued fees of one token to the treasury. Anyone may call it; the destination is fixed.
    /// @dev Separate from `swap`, so a failing treasury transfer can never block trading or withdrawals.
    function collectProtocolFee(address token) external nonReentrant returns (uint256 amount) {
        if (token == token0) {
            amount = protocolFee0;
            protocolFee0 = 0;
        } else if (token == token1) {
            amount = protocolFee1;
            protocolFee1 = 0;
        } else {
            revert InvalidToken();
        }
        address treasury = factory.treasury();
        emit ProtocolFeeCollected(token, treasury, amount);
        IERC20(token).safeTransfer(treasury, amount);
    }

    function _received(address token, uint256 reserve, uint256 fee) private view returns (uint256) {
        return IERC20(token).balanceOf(address(this)) - reserve - fee;
    }

    function _setReserves(uint256 reserve0, uint256 reserve1) private {
        _reserve0 = reserve0.toUint112();
        _reserve1 = reserve1.toUint112();
        emit Sync(_reserve0, _reserve1);
    }
}
