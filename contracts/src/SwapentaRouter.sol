// SPDX-License-Identifier: MIT
pragma solidity 0.8.30;

import {IERC20} from "@openzeppelin/contracts/token/ERC20/IERC20.sol";
import {SafeERC20} from "@openzeppelin/contracts/token/ERC20/utils/SafeERC20.sol";
import {Address} from "@openzeppelin/contracts/utils/Address.sol";
import {ReentrancyGuard} from "@openzeppelin/contracts/utils/ReentrancyGuard.sol";
import {ISwapentaFactory} from "./interfaces/ISwapentaFactory.sol";
import {IWQMS} from "./interfaces/IWQMS.sol";
import {SwapentaMath} from "./libraries/SwapentaMath.sol";
import {SwapentaPair} from "./SwapentaPair.sol";

/// @title Swapenta router
/// @notice The entry point for users. It enforces deadlines and minimum amounts, and wraps native QMS when needed.
/// @dev Holds no funds between transactions and has no owner. Only the caller's own tokens are ever pulled.
///      To pay in native QMS, send it as `msg.value` and use the WQMS address as the token.
///      Fee-on-transfer tokens work in `swapExactInput`. They are not supported for adding liquidity, because the
///      minimum amounts are checked before the token takes its fee.
contract SwapentaRouter is ReentrancyGuard {
    using SafeERC20 for IERC20;

    ISwapentaFactory public immutable factory;
    IWQMS public immutable wqms;

    error Expired(uint256 deadline);
    error ExcessiveInput(uint256 required, uint256 maximum);
    error InsufficientAmount(address token, uint256 amount, uint256 minimum);
    error InsufficientOutput(uint256 received, uint256 minimum);
    error InvalidNativePayment();
    error InvalidPath();
    error PairNotFound(address tokenA, address tokenB);
    error ZeroAddress();

    modifier checked(address to, uint256 deadline) {
        if (block.timestamp > deadline) revert Expired(deadline);
        if (to == address(0)) revert ZeroAddress();
        _;
    }

    constructor(address factory_, address wqms_) {
        if (factory_ == address(0) || wqms_ == address(0)) revert ZeroAddress();
        factory = ISwapentaFactory(factory_);
        wqms = IWQMS(wqms_);
    }

    /// @dev Native QMS only arrives here when WQMS is unwrapped, so a mistaken direct transfer is refused.
    receive() external payable {
        if (msg.sender != address(wqms)) revert InvalidNativePayment();
    }

    // --- Liquidity ---

    /// @notice Adds liquidity at the pool's ratio and creates the pool if it does not exist.
    ///         With `msg.value`, the WQMS side must equal the value sent; the unused part is returned.
    function addLiquidity(
        address tokenA,
        address tokenB,
        uint256 amountADesired,
        uint256 amountBDesired,
        uint256 amountAMin,
        uint256 amountBMin,
        address to,
        uint256 deadline
    )
        external
        payable
        nonReentrant
        checked(to, deadline)
        returns (uint256 amountA, uint256 amountB, uint256 liquidity)
    {
        address pair = factory.getPair(tokenA, tokenB);
        if (pair == address(0)) pair = factory.createPair(tokenA, tokenB);

        (amountA, amountB) = _liquidityAmounts(pair, tokenA, amountADesired, amountBDesired);
        if (amountA < amountAMin) revert InsufficientAmount(tokenA, amountA, amountAMin);
        if (amountB < amountBMin) revert InsufficientAmount(tokenB, amountB, amountBMin);

        _pay(tokenA, pair, amountA);
        _pay(tokenB, pair, amountB);
        liquidity = SwapentaPair(pair).mint(to);

        if (msg.value > 0) {
            // Checked last to keep the stack small; a mismatch reverts everything above.
            bool isA = tokenA == address(wqms);
            if (!isA && tokenB != address(wqms)) revert InvalidNativePayment();
            if (msg.value != (isA ? amountADesired : amountBDesired)) revert InvalidNativePayment();
            _refund(isA ? amountA : amountB);
        }
    }

    /// @notice Redeems LP tokens. With `unwrap`, the WQMS side is paid out as native QMS.
    function removeLiquidity(
        address tokenA,
        address tokenB,
        uint256 liquidity,
        uint256 amountAMin,
        uint256 amountBMin,
        address to,
        uint256 deadline,
        bool unwrap
    ) external nonReentrant checked(to, deadline) returns (uint256 amountA, uint256 amountB) {
        if (unwrap && tokenA != address(wqms) && tokenB != address(wqms)) revert InvalidPath();
        address pair = _pairFor(tokenA, tokenB);
        IERC20(pair).safeTransferFrom(msg.sender, pair, liquidity);

        (uint256 amount0, uint256 amount1) = SwapentaPair(pair).burn(unwrap ? address(this) : to);
        (amountA, amountB) = tokenA < tokenB ? (amount0, amount1) : (amount1, amount0);
        if (amountA < amountAMin) revert InsufficientAmount(tokenA, amountA, amountAMin);
        if (amountB < amountBMin) revert InsufficientAmount(tokenB, amountB, amountBMin);

        if (unwrap) {
            _payOut(tokenA, to, amountA);
            _payOut(tokenB, to, amountB);
        }
    }

    // --- Swaps ---

    /// @notice Sells exactly `amountIn` of `path[0]` and guarantees that `to` receives at least `amountOutMin`.
    function swapExactInput(
        uint256 amountIn,
        uint256 amountOutMin,
        address[] calldata path,
        address to,
        uint256 deadline,
        bool unwrap
    ) external payable nonReentrant checked(to, deadline) returns (uint256 amountOut) {
        if (msg.value > 0 && msg.value != amountIn) revert InvalidNativePayment();
        amountOut = _swap(amountIn, amountOutMin, path, to, unwrap);
    }

    /// @notice Buys at least `amountOut` of the last token and spends at most `amountInMax` of `path[0]`.
    ///         With `msg.value`, it must equal `amountInMax`; the unused part is returned.
    function swapExactOutput(
        uint256 amountOut,
        uint256 amountInMax,
        address[] calldata path,
        address to,
        uint256 deadline,
        bool unwrap
    ) external payable nonReentrant checked(to, deadline) returns (uint256 amountIn) {
        if (msg.value > 0 && msg.value != amountInMax) revert InvalidNativePayment();
        amountIn = getAmountsIn(amountOut, path)[0];
        if (amountIn > amountInMax) revert ExcessiveInput(amountIn, amountInMax);
        _swap(amountIn, amountOut, path, to, unwrap);
        if (msg.value > 0) _refund(amountIn);
    }

    // --- Quotes ---

    function getAmountsOut(uint256 amountIn, address[] calldata path) external view returns (uint256[] memory amounts) {
        _requirePath(path);
        amounts = new uint256[](path.length);
        amounts[0] = amountIn;
        for (uint256 i = 0; i < path.length - 1; ++i) {
            (uint256 reserveIn, uint256 reserveOut) = _reserves(_pairFor(path[i], path[i + 1]), path[i]);
            amounts[i + 1] = SwapentaMath.getAmountOut(amounts[i], reserveIn, reserveOut);
        }
    }

    function getAmountsIn(uint256 amountOut, address[] calldata path) public view returns (uint256[] memory amounts) {
        _requirePath(path);
        amounts = new uint256[](path.length);
        amounts[path.length - 1] = amountOut;
        for (uint256 i = path.length - 1; i > 0; --i) {
            (uint256 reserveIn, uint256 reserveOut) = _reserves(_pairFor(path[i - 1], path[i]), path[i - 1]);
            amounts[i - 1] = SwapentaMath.getAmountIn(amounts[i], reserveIn, reserveOut);
        }
    }

    // --- Internals ---

    /// @dev Output is measured as the recipient's balance change, so the minimum holds whatever the token does.
    function _swap(uint256 amountIn, uint256 amountOutMin, address[] calldata path, address to, bool unwrap)
        private
        returns (uint256 amountOut)
    {
        _requirePath(path);
        if (msg.value > 0 && path[0] != address(wqms)) revert InvalidNativePayment();
        IERC20 tokenOut = IERC20(path[path.length - 1]);
        if (unwrap && address(tokenOut) != address(wqms)) revert InvalidPath();

        address recipient = unwrap ? address(this) : to;
        address pair = _pairFor(path[0], path[1]);
        _pay(path[0], pair, amountIn);

        uint256 balanceBefore = tokenOut.balanceOf(recipient);
        for (uint256 i = 0; i < path.length - 1; ++i) {
            bool last = i == path.length - 2;
            address next = last ? recipient : _pairFor(path[i + 1], path[i + 2]);
            SwapentaPair(pair).swap(path[i], next);
            pair = next;
        }
        amountOut = tokenOut.balanceOf(recipient) - balanceBefore;
        if (amountOut < amountOutMin) revert InsufficientOutput(amountOut, amountOutMin);

        if (unwrap) _payOut(address(tokenOut), to, amountOut);
    }

    function _liquidityAmounts(address pair, address tokenA, uint256 desiredA, uint256 desiredB)
        private
        view
        returns (uint256, uint256)
    {
        (uint256 reserveA, uint256 reserveB) = _reserves(pair, tokenA);
        if (reserveA == 0 && reserveB == 0) return (desiredA, desiredB);
        uint256 matchingB = SwapentaMath.quote(desiredA, reserveA, reserveB);
        if (matchingB <= desiredB) return (desiredA, matchingB);
        return (SwapentaMath.quote(desiredB, reserveB, reserveA), desiredB);
    }

    /// @dev Moves the caller's tokens to a pair, wrapping `msg.value` for the WQMS side.
    function _pay(address token, address pair, uint256 amount) private {
        if (msg.value > 0 && token == address(wqms)) {
            wqms.deposit{value: amount}();
            IERC20(token).safeTransfer(pair, amount);
        } else {
            IERC20(token).safeTransferFrom(msg.sender, pair, amount);
        }
    }

    function _payOut(address token, address to, uint256 amount) private {
        if (token == address(wqms)) {
            wqms.withdraw(amount);
            Address.sendValue(payable(to), amount);
        } else {
            IERC20(token).safeTransfer(to, amount);
        }
    }

    function _refund(uint256 nativeUsed) private {
        if (msg.value > nativeUsed) Address.sendValue(payable(msg.sender), msg.value - nativeUsed);
    }

    function _pairFor(address tokenA, address tokenB) private view returns (address pair) {
        pair = factory.getPair(tokenA, tokenB);
        if (pair == address(0)) revert PairNotFound(tokenA, tokenB);
    }

    function _reserves(address pair, address tokenIn) private view returns (uint256, uint256) {
        (uint256 reserve0, uint256 reserve1) = SwapentaPair(pair).getReserves();
        return tokenIn == SwapentaPair(pair).token0() ? (reserve0, reserve1) : (reserve1, reserve0);
    }

    function _requirePath(address[] calldata path) private pure {
        if (path.length < 2) revert InvalidPath();
    }
}
