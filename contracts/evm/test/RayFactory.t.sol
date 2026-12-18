// SPDX-License-Identifier: MIT
pragma solidity 0.8.39;

import {Test} from "forge-std/Test.sol";
import {RayFactory} from "../src/RayFactory.sol";
import {RayFactoryDeployment} from "../script/DeployRayFactory.s.sol";

/// One entry of `.wallets` in test-vectors.json. vm.parseJson needs the fields in alphabetical order.
struct VectorWallet {
    uint256 index;
    string owner;
    bytes32 ownerKey;
    address receivingAddress;
    string walletId;
}

contract RayFactoryTest is Test {
    string internal constant VECTORS = "../../test-vectors.json";

    RayFactory internal factory;

    function setUp() public {
        factory = RayFactoryDeployment.deploy();
    }

    /// The SDK computes Receiving addresses offline from these two addresses, so they pin
    /// RayFactory's bytecode and the compiler settings in foundry.toml.
    function test_FactoryAndRayAccountSitAtTheAddressesInTheSharedVectors() public view {
        string memory vectors = vm.readFile(VECTORS);

        string memory hint = string.concat(
            "RayFactory moved to ",
            vm.toString(address(factory)),
            ". Set RAY_FACTORY in packages/x402/src/deployment.ts to it, then run `npm run test-vectors`"
        );
        assertEq(address(factory), vm.parseJsonAddress(vectors, ".factory"), hint);
        assertEq(factory.ACCOUNT_IMPLEMENTATION(), vm.parseJsonAddress(vectors, ".accountImplementation"));
    }

    function test_PredictMatchesEveryWalletInTheSharedVectors() public view {
        VectorWallet[] memory wallets = abi.decode(vm.parseJson(vm.readFile(VECTORS), ".wallets"), (VectorWallet[]));
        assertGt(wallets.length, 0);

        for (uint256 i; i < wallets.length; ++i) {
            VectorWallet memory w = wallets[i];
            assertEq(factory.predict(w.ownerKey, uint32(w.index)), w.receivingAddress, w.walletId);
        }
    }

    function test_DeployPutsAClonePointingAtRayAccountAtThePredictedAddress() public {
        bytes32 owner = keccak256("owner");
        address predicted = factory.predict(owner, 0);
        assertEq(predicted.code.length, 0);

        address receivingAddress = factory.deploy(owner, 0);

        assertEq(receivingAddress, predicted);
        // ERC-1167 minimal proxy runtime code, from the EIP.
        assertEq(
            receivingAddress.code,
            abi.encodePacked(
                hex"363d3d373d3d3d363d73", factory.ACCOUNT_IMPLEMENTATION(), hex"5af43d82803e903d91602b57fd5bf3"
            )
        );
    }

    function test_SecondDeployOfTheSameOwnerAndNumberReturnsTheSameAddress() public {
        bytes32 owner = keccak256("owner");
        address first = factory.deploy(owner, 1);

        address second = factory.deploy(owner, 1);

        assertEq(second, first);
    }

    function testFuzz_AnyoneCanDeployAndGetsThePredictedAddress(address caller, bytes32 owner, uint32 index) public {
        address predicted = factory.predict(owner, index);

        vm.prank(caller);
        address receivingAddress = factory.deploy(owner, index);

        assertEq(receivingAddress, predicted);
        assertGt(receivingAddress.code.length, 0);
    }

    function testFuzz_EachOwnerAndNumberHasItsOwnAddress(bytes32 ownerA, uint32 indexA, bytes32 ownerB, uint32 indexB)
        public
        view
    {
        vm.assume(ownerA != ownerB || indexA != indexB);

        assertNotEq(factory.predict(ownerA, indexA), factory.predict(ownerB, indexB));
    }
}
