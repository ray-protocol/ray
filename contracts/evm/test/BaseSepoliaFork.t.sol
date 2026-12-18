// SPDX-License-Identifier: MIT
pragma solidity 0.8.39;

import {Test} from "forge-std/Test.sol";
import {IERC20} from "@openzeppelin/contracts/token/ERC20/IERC20.sol";
import {RayFactory} from "../src/RayFactory.sol";
import {Constants} from "../src/Constants.sol";
import {RayFactoryDeployment} from "../script/DeployRayFactory.s.sol";

contract BaseSepoliaForkTest is Test {
    event DepositForBurn(
        address indexed burnToken,
        uint256 amount,
        address indexed depositor,
        bytes32 mintRecipient,
        uint32 destinationDomain,
        bytes32 destinationTokenMessenger,
        bytes32 destinationCaller,
        uint256 maxFee,
        uint32 indexed minFinalityThreshold,
        bytes hookData
    );

    IERC20 internal constant USDC = IERC20(0x036CbD53842c5426634e7929541eC2318f3dCF7e);
    bytes32 internal constant STELLAR_TOKEN_MESSENGER_MINTER =
        0xda6f9ee0786c812344d82817ef19b648b4af120f8bd10bf658e6b99eacff24b8;
    bytes32 internal constant CCTP_FORWARDER = 0x3de86ac50b47eaf2840fe23e48179551660fd1072fba6f445d4a6bd7af4ab93e;
    bytes32 internal constant SPIKE_OWNER = 0x23e0d3e49abc9e50a159789eb253b762df8e9800f0a011f9dd40c2aec2e111c0;
    bytes internal constant SPIKE_RECIPIENT = "GAR6BU7ETK6J4UFBLF4J5MSTW5RN7DUYADYKAEPZ3VAMFLWC4EI4A3PP";

    RayFactory internal factory;

    function setUp() public {
        vm.createSelectFork(vm.envOr("BASE_SEPOLIA_RPC_URL", string("https://sepolia.base.org")));
        factory = RayFactoryDeployment.deploy();
    }

    function test_ALegBurnsThroughCirclesRealTokenMessengerV2() public {
        address receivingAddress = factory.predict(SPIKE_OWNER, 0);
        deal(address(USDC), receivingAddress, 3_000_000);
        uint256 supplyBefore = USDC.totalSupply();

        vm.expectEmit(Constants.TOKEN_MESSENGER);
        emit DepositForBurn(
            address(USDC),
            2_000_000,
            receivingAddress,
            CCTP_FORWARDER,
            27,
            STELLAR_TOKEN_MESSENGER_MINTER,
            CCTP_FORWARDER,
            312,
            1000,
            abi.encodePacked(new bytes(28), uint32(SPIKE_RECIPIENT.length), SPIKE_RECIPIENT)
        );
        vm.prank(Constants.MESSAGE_TRANSMITTER);
        bool handled = factory.handleReceiveFinalizedMessage(
            27,
            Constants.RAY_ROUTER,
            2000,
            abi.encodePacked(uint8(1), SPIKE_OWNER, uint32(0), uint256(2_000_000), uint256(312), SPIKE_RECIPIENT)
        );

        assertTrue(handled);
        assertEq(USDC.balanceOf(receivingAddress), 1_000_000);
        assertEq(USDC.totalSupply(), supplyBefore - 2_000_000);
    }
}
