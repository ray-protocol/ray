// SPDX-License-Identifier: MIT
pragma solidity 0.8.39;

import {IMessageHandlerV2} from "../../src/interfaces/IMessageHandlerV2.sol";

contract FakeMessageTransmitterV2 {
    uint32 internal constant FINALIZED = 2000;

    function deliver(address recipient, uint32 sourceDomain, bytes32 sender, bytes calldata body) external {
        require(
            IMessageHandlerV2(recipient).handleReceiveFinalizedMessage(sourceDomain, sender, FINALIZED, body),
            "handleReceiveFinalizedMessage() failed"
        );
    }

    function deliverUnfinalized(
        address recipient,
        uint32 sourceDomain,
        bytes32 sender,
        uint32 finalityThresholdExecuted,
        bytes calldata body
    ) external {
        require(
            IMessageHandlerV2(recipient)
                .handleReceiveUnfinalizedMessage(sourceDomain, sender, finalityThresholdExecuted, body),
            "handleReceiveUnfinalizedMessage() failed"
        );
    }
}
