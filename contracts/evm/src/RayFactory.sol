// SPDX-License-Identifier: MIT
pragma solidity 0.8.39;

import {Clones} from "@openzeppelin/contracts/proxy/Clones.sol";
import {Constants} from "./Constants.sol";
import {RayAccount} from "./RayAccount.sol";
import {IMessageHandlerV2} from "./interfaces/IMessageHandlerV2.sol";

contract RayFactory is IMessageHandlerV2 {
    uint256 private constant RECIPIENT_OFFSET = 101;
    bytes32 private constant WALLET_ID_MASK = bytes32(type(uint256).max << 128);

    address public immutable ACCOUNT_IMPLEMENTATION;

    error NotMessageTransmitter();
    error NotFromStellar(uint32 sourceDomain);
    error NotFromRayRouter(bytes32 sender);
    error MalformedBody();

    constructor() {
        ACCOUNT_IMPLEMENTATION = address(new RayAccount());
    }

    function predict(bytes32 owner, uint32 index) external view returns (address) {
        return Clones.predictDeterministicAddress(ACCOUNT_IMPLEMENTATION, _salt(owner, index));
    }

    function deploy(bytes32 owner, uint32 index) external returns (address) {
        return _deploy(owner, index);
    }

    function handleReceiveFinalizedMessage(uint32 sourceDomain, bytes32 sender, uint32, bytes calldata messageBody)
        external
        returns (bool)
    {
        return _handle(sourceDomain, sender, messageBody);
    }

    function handleReceiveUnfinalizedMessage(uint32 sourceDomain, bytes32 sender, uint32, bytes calldata messageBody)
        external
        returns (bool)
    {
        return _handle(sourceDomain, sender, messageBody);
    }

    function _handle(uint32 sourceDomain, bytes32 sender, bytes calldata messageBody) private returns (bool) {
        if (msg.sender != Constants.MESSAGE_TRANSMITTER) revert NotMessageTransmitter();
        if (sourceDomain != Constants.STELLAR_DOMAIN) revert NotFromStellar(sourceDomain);
        if (sender != Constants.RAY_ROUTER) revert NotFromRayRouter(sender);
        if (messageBody.length < RECIPIENT_OFFSET || uint8(messageBody[0]) != Constants.BODY_VERSION) {
            revert MalformedBody();
        }

        bytes32 owner = bytes32(messageBody[1:33]);
        uint32 index = uint32(bytes4(messageBody[33:37]));
        uint256 amount = uint256(bytes32(messageBody[37:69]));
        uint256 maxFee = uint256(bytes32(messageBody[69:101]));
        bytes calldata recipient = messageBody[RECIPIENT_OFFSET:];

        RayAccount(_deploy(owner, index)).burn(amount, maxFee, recipient);
        return true;
    }

    function _deploy(bytes32 owner, uint32 index) private returns (address receivingAddress) {
        bytes32 salt = _salt(owner, index);
        receivingAddress = Clones.predictDeterministicAddress(ACCOUNT_IMPLEMENTATION, salt);
        if (receivingAddress.code.length == 0) {
            Clones.cloneDeterministic(ACCOUNT_IMPLEMENTATION, salt);
        }
    }

    function _salt(bytes32 owner, uint32 index) private pure returns (bytes32) {
        return keccak256(abi.encodePacked("ray.wallet.v1", owner, index)) & WALLET_ID_MASK;
    }
}
