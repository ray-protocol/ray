// SPDX-License-Identifier: MIT
pragma solidity 0.8.39;

import {Script} from "forge-std/Script.sol";
import {RayFactory} from "../src/RayFactory.sol";

/// @notice Where RayFactory lives: the same CREATE2 deployer and salt on every chain, so the same
/// bytecode lands at the same address everywhere.
library RayFactoryDeployment {
    /// @dev Arachnid's deterministic deployment proxy, live on every Ray chain (docs/research/build-facts.md).
    address internal constant CREATE2_DEPLOYER = 0x4e59b44847b379578588920cA78FbF26c0B4956C;
    bytes32 internal constant SALT = bytes32(0);

    function predict() internal pure returns (address) {
        bytes32 initCodeHash = keccak256(type(RayFactory).creationCode);
        return
            address(uint160(uint256(keccak256(abi.encodePacked(bytes1(0xff), CREATE2_DEPLOYER, SALT, initCodeHash)))));
    }

    /// @dev Deploys RayFactory unless it is already there.
    function deploy() internal returns (RayFactory) {
        address factory = predict();
        if (factory.code.length == 0) {
            (bool ok,) = CREATE2_DEPLOYER.call(abi.encodePacked(SALT, type(RayFactory).creationCode));
            require(ok && factory.code.length > 0, "RayFactory deploy failed");
        }
        return RayFactory(factory);
    }
}

/// forge script script/DeployRayFactory.s.sol --rpc-url <chain> --broadcast
contract DeployRayFactory is Script {
    function run() external returns (RayFactory factory) {
        vm.startBroadcast();
        factory = RayFactoryDeployment.deploy();
        vm.stopBroadcast();
    }
}
