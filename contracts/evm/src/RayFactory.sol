// SPDX-License-Identifier: MIT
pragma solidity 0.8.39;

import {Clones} from "@openzeppelin/contracts/proxy/Clones.sol";
import {RayAccount} from "./RayAccount.sol";

/// @title RayFactory
/// @notice Finds and deploys Receiving addresses. A Receiving address depends only on its Owner and
/// the Unified Wallet's number (ADR 0003), so anyone can rebuild it from public data:
///
///     walletId          = bytes16(keccak256("ray.wallet.v1" ‖ owner ‖ uint32 index))
///     Receiving address = CREATE2(this, salt = bytes32(walletId), init code = ERC-1167 clone of ACCOUNT_IMPLEMENTATION)
///
/// `owner` is the Owner's 32-byte ed25519 public key, the payload of its G… address.
/// @dev No admin. The factory is deployed through the same CREATE2 deployer and salt on every chain
/// (script/DeployRayFactory.s.sol), so it and every Receiving address have the same address everywhere.
contract RayFactory {
    /// @notice The RayAccount that every Receiving address clones.
    address public immutable ACCOUNT_IMPLEMENTATION;

    constructor() {
        ACCOUNT_IMPLEMENTATION = address(new RayAccount());
    }

    /// @notice The Receiving address of the Owner's Unified Wallet number `index`, deployed or not.
    function predict(bytes32 owner, uint32 index) external view returns (address) {
        return Clones.predictDeterministicAddress(ACCOUNT_IMPLEMENTATION, _salt(owner, index));
    }

    /// @notice Deploys the Receiving address of the Owner's Unified Wallet number `index` if it has no
    /// code yet, and returns it. Open to anyone; calling it again returns the same address.
    function deploy(bytes32 owner, uint32 index) external returns (address receivingAddress) {
        bytes32 salt = _salt(owner, index);
        receivingAddress = Clones.predictDeterministicAddress(ACCOUNT_IMPLEMENTATION, salt);
        if (receivingAddress.code.length == 0) {
            Clones.cloneDeterministic(ACCOUNT_IMPLEMENTATION, salt);
        }
    }

    function _salt(bytes32 owner, uint32 index) private pure returns (bytes32) {
        // The truncation is the definition: walletId is the first 16 bytes of the hash.
        // forge-lint: disable-next-line(unsafe-typecast)
        return bytes32(bytes16(keccak256(abi.encodePacked("ray.wallet.v1", owner, index))));
    }
}
