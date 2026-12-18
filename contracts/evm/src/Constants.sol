// SPDX-License-Identifier: MIT
pragma solidity 0.8.39;

library Constants {
    uint32 internal constant STELLAR_DOMAIN = 27;
    uint32 internal constant FAST_TRANSFER_THRESHOLD = 1000;
    uint256 internal constant MIN_LEG_AMOUNT = 1e6;
    uint8 internal constant BODY_VERSION = 1;

    address internal constant MESSAGE_TRANSMITTER = 0xE737e5cEBEEBa77EFE34D4aa090756590b1CE275;
    address internal constant TOKEN_MESSENGER = 0x8FE6B999Dc680CcFDD5Bf7EB0974218be2542DAA;
    bytes32 internal constant STELLAR_CCTP_FORWARDER =
        0x3de86ac50b47eaf2840fe23e48179551660fd1072fba6f445d4a6bd7af4ab93e;
    bytes32 internal constant RAY_ROUTER = 0xf8cac0c73b019cd3aba8522adcd91b37c572e334abe64b3ac5e1b50c1d8f7287;

    uint256 internal constant BASE_SEPOLIA = 84532;
    uint256 internal constant ARBITRUM_SEPOLIA = 421614;
    uint256 internal constant ARC_TESTNET = 5042002;

    error UnsupportedChain(uint256 chainId);

    function usdc() internal view returns (address) {
        if (block.chainid == BASE_SEPOLIA) return 0x036CbD53842c5426634e7929541eC2318f3dCF7e;
        if (block.chainid == ARBITRUM_SEPOLIA) return 0x75faf114eafb1BDbe2F0316DF893fd58CE46AA4d;
        if (block.chainid == ARC_TESTNET) return 0x3600000000000000000000000000000000000000;
        revert UnsupportedChain(block.chainid);
    }
}
