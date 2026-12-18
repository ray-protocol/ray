// SPDX-License-Identifier: MIT
pragma solidity 0.8.39;

import {Script} from "forge-std/Script.sol";
import {RayFactory} from "../src/RayFactory.sol";
import {Constants} from "../src/Constants.sol";

library RayFactoryDeployment {
    address internal constant CREATE2_DEPLOYER = 0x4e59b44847b379578588920cA78FbF26c0B4956C;
    bytes32 internal constant SALT = bytes32(0);

    function predict() internal pure returns (address) {
        bytes32 initCodeHash = keccak256(type(RayFactory).creationCode);
        return
            address(uint160(uint256(keccak256(abi.encodePacked(bytes1(0xff), CREATE2_DEPLOYER, SALT, initCodeHash)))));
    }

    function deploy() internal returns (RayFactory) {
        address factory = predict();
        if (factory.code.length == 0) {
            (bool ok,) = CREATE2_DEPLOYER.call(abi.encodePacked(SALT, type(RayFactory).creationCode));
            require(ok && factory.code.length > 0, "RayFactory deploy failed");
        }
        return RayFactory(factory);
    }
}

contract DeployRayFactory is Script {
    function run() external returns (RayFactory factory) {
        require(Constants.RAY_ROUTER != bytes32(0), "RAY_ROUTER is not set");
        vm.startBroadcast();
        factory = RayFactoryDeployment.deploy();
        vm.stopBroadcast();
    }
}
