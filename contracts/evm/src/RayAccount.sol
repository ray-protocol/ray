// SPDX-License-Identifier: MIT
pragma solidity 0.8.39;

/// @title RayAccount
/// @notice The code behind every Receiving address. Each Receiving address is an ERC-1167 minimal
/// clone of the one RayAccount that RayFactory deploys in its constructor.
/// @dev Stateless and with no admin. It holds USDC and will only burn it to Stellar on an order
/// from RayFactory; that `burn` arrives with the factory's Circle message handling.
contract RayAccount {}
