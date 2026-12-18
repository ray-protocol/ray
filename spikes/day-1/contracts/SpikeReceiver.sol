// SPDX-License-Identifier: MIT
pragma solidity 0.8.30;

/// Throwaway receiver for day-1 check 1 and 2. It logs every CCTP message that
/// Circle's MessageTransmitterV2 delivers, and which handler it reached.
contract SpikeReceiver {
    address public constant MESSAGE_TRANSMITTER = 0xE737e5cEBEEBa77EFE34D4aa090756590b1CE275;

    enum Handler { None, Finalized, Unfinalized }

    event Received(
        Handler indexed handler,
        uint32 sourceDomain,
        bytes32 sender,
        uint32 finalityThresholdExecuted,
        bytes messageBody
    );

    function handleReceiveFinalizedMessage(
        uint32 sourceDomain,
        bytes32 sender,
        uint32 finalityThresholdExecuted,
        bytes calldata messageBody
    ) external returns (bool) {
        return _log(Handler.Finalized, sourceDomain, sender, finalityThresholdExecuted, messageBody);
    }

    function handleReceiveUnfinalizedMessage(
        uint32 sourceDomain,
        bytes32 sender,
        uint32 finalityThresholdExecuted,
        bytes calldata messageBody
    ) external returns (bool) {
        return _log(Handler.Unfinalized, sourceDomain, sender, finalityThresholdExecuted, messageBody);
    }

    function _log(
        Handler handler,
        uint32 sourceDomain,
        bytes32 sender,
        uint32 finalityThresholdExecuted,
        bytes calldata messageBody
    ) private returns (bool) {
        require(msg.sender == MESSAGE_TRANSMITTER, "not MessageTransmitterV2");
        emit Received(handler, sourceDomain, sender, finalityThresholdExecuted, messageBody);
        return true;
    }
}
