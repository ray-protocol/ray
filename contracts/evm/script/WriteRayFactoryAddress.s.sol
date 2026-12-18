// SPDX-License-Identifier: MIT
pragma solidity 0.8.39;

import {Script} from "forge-std/Script.sol";
import {RayFactoryDeployment} from "./DeployRayFactory.s.sol";

contract WriteRayFactoryAddress is Script {
    string internal constant SDK_ADDRESS_FILE = "../../packages/x402/src/ray-factory.json";

    function run() external {
        string memory json = string.concat('{\n  "address": "', vm.toString(RayFactoryDeployment.predict()), '"\n}\n');
        vm.writeFile(SDK_ADDRESS_FILE, json);
    }
}
