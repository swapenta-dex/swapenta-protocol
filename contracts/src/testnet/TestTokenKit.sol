// SPDX-License-Identifier: MIT
pragma solidity 0.8.30;

import {ERC20} from "@openzeppelin/contracts/token/ERC20/ERC20.sol";
import {SwapentaRouter} from "../SwapentaRouter.sol";

/// @notice A token for trying Swapenta on a test network. It has no value and is not issued by, or
///         backed by, the companies behind any real coin with a similar name.
contract TestToken is ERC20 {
    address public immutable kit = msg.sender;
    uint8 private immutable _decimals;

    error OnlyKit();

    constructor(string memory name_, string memory symbol_, uint8 decimals_) ERC20(name_, symbol_) {
        _decimals = decimals_;
    }

    function decimals() public view override returns (uint8) {
        return _decimals;
    }

    function mint(address to, uint256 amount) external {
        if (msg.sender != kit) revert OnlyKit();
        _mint(to, amount);
    }
}

/// @title Swapenta test token kit
/// @notice Creates five test tokens, opens the first pools, and gives anyone a small amount of each token once a day.
/// @dev For test networks only. The ratios used in `seed` are arbitrary round numbers, not market prices.
contract TestTokenKit {
    uint256 public constant CLAIM_INTERVAL = 1 days;

    address public immutable owner;
    SwapentaRouter public immutable router;
    TestToken public immutable tUSD;
    TestToken public immutable tUSDC;
    TestToken public immutable tBTC;
    TestToken public immutable tETH;
    TestToken public immutable tUSDT;

    bool public seeded;
    mapping(address account => uint256 timestamp) public nextClaimAt;

    event Claimed(address indexed account);
    event Seeded(uint256 nativeAmount);

    error AlreadySeeded();
    error ClaimedRecently(uint256 availableAt);
    error OnlyOwner();

    constructor(address owner_, address payable router_) {
        owner = owner_;
        router = SwapentaRouter(router_);
        tUSD = new TestToken("Test USD", "tUSD", 6);
        tUSDC = new TestToken("Test USDC", "tUSDC", 6);
        tBTC = new TestToken("Test BTC", "tBTC", 8);
        tETH = new TestToken("Test ETH", "tETH", 18);
        tUSDT = new TestToken("Test USDT", "tUSDT", 6);
    }

    /// @notice Sends one day's test tokens to the caller.
    function claim() external {
        if (block.timestamp < nextClaimAt[msg.sender]) revert ClaimedRecently(nextClaimAt[msg.sender]);
        nextClaimAt[msg.sender] = block.timestamp + CLAIM_INTERVAL;
        tUSD.mint(msg.sender, 1_000e6);
        tUSDC.mint(msg.sender, 1_000e6);
        tBTC.mint(msg.sender, 0.01e8);
        tETH.mint(msg.sender, 0.5e18);
        tUSDT.mint(msg.sender, 1_000e6);
        emit Claimed(msg.sender);
    }

    /// @notice Opens the first pools once. The owner receives the LP tokens. `msg.value` funds the QMS side of QMS/tUSD.
    function seed() external payable {
        if (msg.sender != owner) revert OnlyOwner();
        if (seeded) revert AlreadySeeded();
        seeded = true;

        _pool(tUSDC, 1_000_000e6, 1_000_000e6);
        _pool(tBTC, 10e8, 1_000_000e6);
        _pool(tETH, 500e18, 1_000_000e6);
        _pool(tUSDT, 1_000_000e6, 1_000_000e6);

        address wqms = address(router.wqms());
        uint256 usd = msg.value * 100 / 1e12; // 100 tUSD per QMS, converted from 18 to 6 decimals
        _mintAndApprove(tUSD, usd);
        router.addLiquidity{value: msg.value}(address(tUSD), wqms, usd, msg.value, 0, 0, owner, block.timestamp);
        emit Seeded(msg.value);
    }

    function _pool(TestToken token, uint256 amount, uint256 usd) private {
        _mintAndApprove(token, amount);
        _mintAndApprove(tUSD, usd);
        router.addLiquidity(address(token), address(tUSD), amount, usd, 0, 0, owner, block.timestamp);
    }

    function _mintAndApprove(TestToken token, uint256 amount) private {
        token.mint(address(this), amount);
        token.approve(address(router), amount);
    }
}
