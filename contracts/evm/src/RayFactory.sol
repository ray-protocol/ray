// SPDX-License-Identifier: MIT
pragma solidity 0.8.39;

import {Clones} from "@openzeppelin/contracts/proxy/Clones.sol";
import {RayAccount} from "./RayAccount.sol";

contract RayFactory {
    address public immutable ACCOUNT_IMPLEMENTATION;

    constructor() {
        ACCOUNT_IMPLEMENTATION = address(new RayAccount());
    }

    function predict(bytes32 owner, uint32 index) external view returns (address) {
        return Clones.predictDeterministicAddress(ACCOUNT_IMPLEMENTATION, _salt(owner, index));
    }

    function deploy(bytes32 owner, uint32 index) external returns (address receivingAddress) {
        bytes32 salt = _salt(owner, index);
        receivingAddress = Clones.predictDeterministicAddress(ACCOUNT_IMPLEMENTATION, salt);
        if (receivingAddress.code.length == 0) {
            Clones.cloneDeterministic(ACCOUNT_IMPLEMENTATION, salt);
        }
    }

    function _salt(bytes32 owner, uint32 index) private pure returns (bytes32) {
        // forge-lint: disable-next-line(unsafe-typecast)
        return bytes32(bytes16(keccak256(abi.encodePacked("ray.wallet.v1", owner, index))));
    }
}
