// SPDX-License-Identifier: MIT
pragma solidity 0.8.39;

import {IERC20} from "@openzeppelin/contracts/token/ERC20/IERC20.sol";

struct DepositForBurnWithHook {
    address depositor;
    uint256 amount;
    uint32 destinationDomain;
    bytes32 mintRecipient;
    address burnToken;
    bytes32 destinationCaller;
    uint256 maxFee;
    uint32 minFinalityThreshold;
    bytes hookData;
}

contract FakeTokenMessengerV2 {
    DepositForBurnWithHook[] private calls;

    function depositForBurnWithHook(
        uint256 amount,
        uint32 destinationDomain,
        bytes32 mintRecipient,
        address burnToken,
        bytes32 destinationCaller,
        uint256 maxFee,
        uint32 minFinalityThreshold,
        bytes calldata hookData
    ) external {
        require(IERC20(burnToken).transferFrom(msg.sender, address(this), amount), "transferFrom failed");
        calls.push(
            DepositForBurnWithHook(
                msg.sender,
                amount,
                destinationDomain,
                mintRecipient,
                burnToken,
                destinationCaller,
                maxFee,
                minFinalityThreshold,
                hookData
            )
        );
    }

    function callCount() external view returns (uint256) {
        return calls.length;
    }

    function lastCall() external view returns (DepositForBurnWithHook memory) {
        return calls[calls.length - 1];
    }
}
