// SPDX-License-Identifier: MIT
pragma solidity 0.8.39;

import {IERC20} from "@openzeppelin/contracts/token/ERC20/IERC20.sol";
import {SafeERC20} from "@openzeppelin/contracts/token/ERC20/utils/SafeERC20.sol";
import {SafeCast} from "@openzeppelin/contracts/utils/math/SafeCast.sol";
import {Constants} from "./Constants.sol";
import {ITokenMessengerV2} from "./interfaces/ITokenMessengerV2.sol";

contract RayAccount {
    using SafeERC20 for IERC20;

    uint32 private constant FORWARDER_HOOK_VERSION = 0;

    address private immutable FACTORY = msg.sender;

    event LegBurned(uint256 amount, uint256 maxFee, bytes recipient);
    event LegFailed(uint256 amount, uint256 balance);

    error NotRayFactory();

    function burn(uint256 amount, uint256 maxFee, bytes calldata recipient) external {
        if (msg.sender != FACTORY) revert NotRayFactory();

        IERC20 usdc = IERC20(Constants.usdc());
        uint256 balance = usdc.balanceOf(address(this));
        if (amount < Constants.MIN_LEG_AMOUNT || amount > balance) {
            emit LegFailed(amount, balance);
            return;
        }

        emit LegBurned(amount, maxFee, recipient);
        usdc.forceApprove(Constants.TOKEN_MESSENGER, amount);
        ITokenMessengerV2(Constants.TOKEN_MESSENGER)
            .depositForBurnWithHook(
                amount,
                Constants.STELLAR_DOMAIN,
                Constants.STELLAR_CCTP_FORWARDER,
                address(usdc),
                Constants.STELLAR_CCTP_FORWARDER,
                maxFee,
                Constants.FAST_TRANSFER_THRESHOLD,
                abi.encodePacked(bytes24(0), FORWARDER_HOOK_VERSION, SafeCast.toUint32(recipient.length), recipient)
            );
    }
}
