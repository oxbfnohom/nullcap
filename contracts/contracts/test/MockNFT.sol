// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

/**
 * @title MockNFT
 * @notice Minimal ERC-721 mock for testing operator setApprovalForAll drain and revoke flows.
 */
contract MockNFT {
    mapping(uint256 => address) public ownerOf;
    mapping(address => mapping(address => bool)) public isApprovedForAll;

    error ZeroAddress();
    error AlreadyMinted();
    error NotOwner();
    error NotApproved();

    event Transfer(address indexed from, address indexed to, uint256 indexed tokenId);
    event ApprovalForAll(address indexed owner, address indexed operator, bool approved);

    function mint(address to, uint256 tokenId) external {
        if (to == address(0)) revert ZeroAddress();
        if (ownerOf[tokenId] != address(0)) revert AlreadyMinted();
        ownerOf[tokenId] = to;
        emit Transfer(address(0), to, tokenId);
    }

    function setApprovalForAll(address operator, bool approved) external {
        if (operator == address(0)) revert ZeroAddress();
        isApprovedForAll[msg.sender][operator] = approved;
        emit ApprovalForAll(msg.sender, operator, approved);
    }

    function transferFrom(address from, address to, uint256 tokenId) external {
        if (to == address(0)) revert ZeroAddress();
        if (ownerOf[tokenId] != from) revert NotOwner();
        if (msg.sender != from && !isApprovedForAll[from][msg.sender]) revert NotApproved();
        ownerOf[tokenId] = to;
        emit Transfer(from, to, tokenId);
    }
}
