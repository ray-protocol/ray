// SPDX-License-Identifier: MIT
pragma solidity 0.8.39;

import {Test} from "forge-std/Test.sol";
import {RayFactory} from "../src/RayFactory.sol";
import {RayAccount} from "../src/RayAccount.sol";
import {Constants} from "../src/Constants.sol";
import {RayFactoryDeployment} from "../script/DeployRayFactory.s.sol";
import {FakeUSDC} from "./fakes/FakeUSDC.sol";
import {FakeMessageTransmitterV2} from "./fakes/FakeMessageTransmitterV2.sol";
import {FakeTokenMessengerV2, DepositForBurnWithHook} from "./fakes/FakeTokenMessengerV2.sol";

contract LegTest is Test {
    bytes32 internal constant SPIKE_OWNER = 0x23e0d3e49abc9e50a159789eb253b762df8e9800f0a011f9dd40c2aec2e111c0;
    bytes internal constant SPIKE_RECIPIENT = "GAR6BU7ETK6J4UFBLF4J5MSTW5RN7DUYADYKAEPZ3VAMFLWC4EI4A3PP";
    bytes32 internal constant CCTP_FORWARDER = 0x3de86ac50b47eaf2840fe23e48179551660fd1072fba6f445d4a6bd7af4ab93e;
    address internal constant BASE_SEPOLIA_USDC = 0x036CbD53842c5426634e7929541eC2318f3dCF7e;

    RayFactory internal factory;
    FakeUSDC internal usdc;
    FakeMessageTransmitterV2 internal transmitter;
    FakeTokenMessengerV2 internal messenger;

    function setUp() public {
        vm.chainId(84532);
        deployCodeTo("FakeUSDC.sol:FakeUSDC", BASE_SEPOLIA_USDC);
        deployCodeTo("FakeMessageTransmitterV2.sol:FakeMessageTransmitterV2", Constants.MESSAGE_TRANSMITTER);
        deployCodeTo("FakeTokenMessengerV2.sol:FakeTokenMessengerV2", Constants.TOKEN_MESSENGER);
        usdc = FakeUSDC(BASE_SEPOLIA_USDC);
        transmitter = FakeMessageTransmitterV2(Constants.MESSAGE_TRANSMITTER);
        messenger = FakeTokenMessengerV2(Constants.TOKEN_MESSENGER);
        factory = RayFactoryDeployment.deploy();
    }

    function body(bytes32 owner, uint32 index, uint256 amount, uint256 maxFee, bytes memory recipient)
        internal
        pure
        returns (bytes memory)
    {
        return abi.encodePacked(uint8(1), owner, index, amount, maxFee, recipient);
    }

    function hookData(bytes memory recipient) internal pure returns (bytes memory) {
        return abi.encodePacked(new bytes(28), uint32(recipient.length), recipient);
    }

    function deliverFromRayRouter(bytes memory messageBody) internal {
        transmitter.deliver(address(factory), 27, Constants.RAY_ROUTER, messageBody);
    }

    function test_AValidMessageDeploysTheReceivingAddressAndBurnsToTheStellarForwarder() public {
        address receivingAddress = factory.predict(SPIKE_OWNER, 0);
        usdc.mint(receivingAddress, 5_000_000);
        assertEq(receivingAddress.code.length, 0);

        deliverFromRayRouter(body(SPIKE_OWNER, 0, 1_000_000, 156, SPIKE_RECIPIENT));

        assertGt(receivingAddress.code.length, 0);
        assertEq(messenger.callCount(), 1);
        DepositForBurnWithHook memory call = messenger.lastCall();
        assertEq(call.depositor, receivingAddress);
        assertEq(call.amount, 1_000_000);
        assertEq(call.destinationDomain, 27);
        assertEq(call.mintRecipient, CCTP_FORWARDER);
        assertEq(call.burnToken, BASE_SEPOLIA_USDC);
        assertEq(call.destinationCaller, CCTP_FORWARDER);
        assertEq(call.maxFee, 156);
        assertEq(call.minFinalityThreshold, 1000);
        assertEq(
            call.hookData,
            hex"00000000000000000000000000000000000000000000000000000000000000384741523642553745544b364a345546424c46344a354d53545735524e374455594144594b4145505a3356414d464c57433445493441335050"
        );
        assertEq(usdc.balanceOf(receivingAddress), 4_000_000);
    }

    function test_TheUnfinalizedHandlerBurnsTheSameWay() public {
        address receivingAddress = factory.predict(SPIKE_OWNER, 2);
        usdc.mint(receivingAddress, 1_000_000);

        transmitter.deliverUnfinalized(
            address(factory), 27, Constants.RAY_ROUTER, 1000, body(SPIKE_OWNER, 2, 1_000_000, 156, SPIKE_RECIPIENT)
        );

        assertEq(messenger.callCount(), 1);
        assertEq(messenger.lastCall().depositor, receivingAddress);
        assertEq(usdc.balanceOf(receivingAddress), 0);
    }

    function test_AnAlreadyDeployedReceivingAddressBurnsAgain() public {
        address receivingAddress = factory.deploy(SPIKE_OWNER, 0);
        usdc.mint(receivingAddress, 3_000_000);

        deliverFromRayRouter(body(SPIKE_OWNER, 0, 1_000_000, 0, SPIKE_RECIPIENT));
        deliverFromRayRouter(body(SPIKE_OWNER, 0, 2_000_000, 0, SPIKE_RECIPIENT));

        assertEq(messenger.callCount(), 2);
        assertEq(usdc.balanceOf(receivingAddress), 0);
    }

    function test_ABurnedLegIsLoggedByTheReceivingAddress() public {
        address receivingAddress = factory.predict(SPIKE_OWNER, 0);
        usdc.mint(receivingAddress, 1_000_000);

        vm.expectEmit(receivingAddress);
        emit RayAccount.LegBurned(1_000_000, 156, SPIKE_RECIPIENT);
        deliverFromRayRouter(body(SPIKE_OWNER, 0, 1_000_000, 156, SPIKE_RECIPIENT));
    }

    function test_AShortBalanceFailsTheLegWithoutMovingAnything() public {
        address receivingAddress = factory.predict(SPIKE_OWNER, 0);
        usdc.mint(receivingAddress, 1_999_999);

        vm.expectEmit(receivingAddress);
        emit RayAccount.LegFailed(2_000_000, 1_999_999);
        deliverFromRayRouter(body(SPIKE_OWNER, 0, 2_000_000, 156, SPIKE_RECIPIENT));

        assertGt(receivingAddress.code.length, 0);
        assertEq(messenger.callCount(), 0);
        assertEq(usdc.balanceOf(receivingAddress), 1_999_999);
    }

    function test_AnAmountUnderOneUsdcFailsTheLegWithoutMovingAnything() public {
        address receivingAddress = factory.predict(SPIKE_OWNER, 0);
        usdc.mint(receivingAddress, 5_000_000);

        vm.expectEmit(receivingAddress);
        emit RayAccount.LegFailed(999_999, 5_000_000);
        deliverFromRayRouter(body(SPIKE_OWNER, 0, 999_999, 0, SPIKE_RECIPIENT));

        assertEq(messenger.callCount(), 0);
        assertEq(usdc.balanceOf(receivingAddress), 5_000_000);
    }

    function test_AMessageThatDoesNotComeFromMessageTransmitterV2Reverts() public {
        bytes memory messageBody = body(SPIKE_OWNER, 0, 1_000_000, 0, SPIKE_RECIPIENT);

        vm.expectRevert(RayFactory.NotMessageTransmitter.selector);
        factory.handleReceiveFinalizedMessage(27, Constants.RAY_ROUTER, 2000, messageBody);

        vm.expectRevert(RayFactory.NotMessageTransmitter.selector);
        factory.handleReceiveUnfinalizedMessage(27, Constants.RAY_ROUTER, 1000, messageBody);
    }

    function testFuzz_AMessageFromAnotherDomainReverts(uint32 sourceDomain) public {
        vm.assume(sourceDomain != 27);

        bytes memory messageBody = body(SPIKE_OWNER, 0, 1_000_000, 0, SPIKE_RECIPIENT);

        vm.expectRevert(abi.encodeWithSelector(RayFactory.NotFromStellar.selector, sourceDomain));
        transmitter.deliver(address(factory), sourceDomain, Constants.RAY_ROUTER, messageBody);

        vm.expectRevert(abi.encodeWithSelector(RayFactory.NotFromStellar.selector, sourceDomain));
        transmitter.deliverUnfinalized(address(factory), sourceDomain, Constants.RAY_ROUTER, 1000, messageBody);
    }

    function testFuzz_AMessageFromAnotherSenderReverts(bytes32 sender) public {
        vm.assume(sender != Constants.RAY_ROUTER);

        bytes memory messageBody = body(SPIKE_OWNER, 0, 1_000_000, 0, SPIKE_RECIPIENT);

        vm.expectRevert(abi.encodeWithSelector(RayFactory.NotFromRayRouter.selector, sender));
        transmitter.deliver(address(factory), 27, sender, messageBody);

        vm.expectRevert(abi.encodeWithSelector(RayFactory.NotFromRayRouter.selector, sender));
        transmitter.deliverUnfinalized(address(factory), 27, sender, 1000, messageBody);
    }

    function test_AMessageFromTheSpikeAccountRatherThanRayRouterReverts() public {
        vm.expectRevert(abi.encodeWithSelector(RayFactory.NotFromRayRouter.selector, SPIKE_OWNER));
        transmitter.deliver(address(factory), 27, SPIKE_OWNER, body(SPIKE_OWNER, 0, 1_000_000, 0, SPIKE_RECIPIENT));
    }

    function test_ABodyTooShortForItsFixedFieldsReverts() public {
        bytes memory full = body(SPIKE_OWNER, 0, 1_000_000, 0, "");
        bytes memory short = new bytes(full.length - 1);
        for (uint256 i; i < short.length; ++i) {
            short[i] = full[i];
        }

        vm.expectRevert(RayFactory.MalformedBody.selector);
        deliverFromRayRouter(short);
    }

    function testFuzz_ABodyWithAnotherVersionReverts(uint8 version) public {
        vm.assume(version != 1);

        vm.expectRevert(RayFactory.MalformedBody.selector);
        deliverFromRayRouter(
            abi.encodePacked(version, SPIKE_OWNER, uint32(0), uint256(1e6), uint256(0), SPIKE_RECIPIENT)
        );
    }

    function testFuzz_OnlyRayFactoryCanCallBurn(address caller) public {
        vm.assume(caller != address(factory));
        address receivingAddress = factory.deploy(SPIKE_OWNER, 0);
        RayAccount implementation = RayAccount(factory.ACCOUNT_IMPLEMENTATION());
        usdc.mint(receivingAddress, 1_000_000);

        vm.prank(caller);
        vm.expectRevert(RayAccount.NotRayFactory.selector);
        RayAccount(receivingAddress).burn(1_000_000, 0, SPIKE_RECIPIENT);

        vm.prank(caller);
        vm.expectRevert(RayAccount.NotRayFactory.selector);
        implementation.burn(1_000_000, 0, SPIKE_RECIPIENT);

        assertEq(usdc.balanceOf(receivingAddress), 1_000_000);
    }

    function testFuzz_ALegBurnsExactlyWhenTheAmountIsAtLeastOneUsdcAndAtMostTheBalance(
        uint256 amount,
        uint256 balance,
        uint256 maxFee
    ) public {
        address receivingAddress = factory.predict(SPIKE_OWNER, 0);
        usdc.mint(receivingAddress, balance);

        deliverFromRayRouter(body(SPIKE_OWNER, 0, amount, maxFee, SPIKE_RECIPIENT));

        bool burns = amount >= 1_000_000 && amount <= balance;
        assertEq(messenger.callCount(), burns ? 1 : 0);
        assertEq(usdc.balanceOf(receivingAddress), burns ? balance - amount : balance);
    }

    function testFuzz_EveryBodyFieldReachesTheBurn(
        bytes32 owner,
        uint32 index,
        uint256 amount,
        uint256 maxFee,
        bytes memory recipient
    ) public {
        amount = bound(amount, 1_000_000, type(uint256).max);
        address receivingAddress = factory.predict(owner, index);
        usdc.mint(receivingAddress, amount);

        deliverFromRayRouter(body(owner, index, amount, maxFee, recipient));

        DepositForBurnWithHook memory call = messenger.lastCall();
        assertEq(call.depositor, receivingAddress);
        assertEq(call.amount, amount);
        assertEq(call.maxFee, maxFee);
        assertEq(call.hookData, hookData(recipient));
    }

    function test_EveryBodyInTheSharedVectorsDecodesIntoItsBurn() public {
        string memory vectors = vm.readFile("../../test-vectors.json");
        uint256 fresh = vm.snapshotState();
        uint256 i;
        for (; vm.keyExistsJson(vectors, bodyAt(i)); ++i) {
            vm.revertToState(fresh);
            string memory at = bodyAt(i);
            uint256 amount = vm.parseJsonUint(vectors, string.concat(at, ".amount"));
            uint256 maxFee = vm.parseJsonUint(vectors, string.concat(at, ".maxFee"));
            string memory recipient = vm.parseJsonString(vectors, string.concat(at, ".recipient"));
            address receivingAddress = factory.predict(
                vm.parseJsonBytes32(vectors, string.concat(at, ".ownerKey")),
                uint32(vm.parseJsonUint(vectors, string.concat(at, ".index")))
            );
            deal(address(usdc), receivingAddress, amount);

            deliverFromRayRouter(vm.parseJsonBytes(vectors, string.concat(at, ".body")));

            DepositForBurnWithHook memory call = messenger.lastCall();
            assertEq(messenger.callCount(), 1, recipient);
            assertEq(call.depositor, receivingAddress, recipient);
            assertEq(call.amount, amount, recipient);
            assertEq(call.maxFee, maxFee, recipient);
            assertEq(call.hookData, hookData(bytes(recipient)), recipient);
        }
        assertGt(i, 0);
    }

    function bodyAt(uint256 i) internal pure returns (string memory) {
        return string.concat(".bodies[", vm.toString(i), "]");
    }
}
