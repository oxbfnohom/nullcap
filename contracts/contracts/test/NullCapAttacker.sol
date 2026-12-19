// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

import {FHE, ebool, euint32, euint64} from "@fhevm/solidity/lib/FHE.sol";
import {ZamaBscConfig} from "../ZamaBscConfig.sol";

interface INullCapTarget {
    function balanceOf(address account) external view returns (euint64);

    function getAgentPolicyEncrypted(address agent)
        external
        view
        returns (euint64 budgetCap, euint64 maxPerCall, euint64 spent, euint32 approvedCalls);

    function getReceipt(bytes32 receiptId)
        external
        view
        returns (
            address owner,
            address agent,
            address merchant,
            bytes32 resourceHash,
            uint64 timestamp,
            euint64 settledAmount,
            ebool approved
        );
}

/**
 * @title NullCapAttacker
 * @notice On-chain adversarial contract used solely in tests to prove Zama ACL isolation.
 * @dev Attempts to read ciphertext handles from NullCapVault and re-delegate decryption rights
 *      to an unauthorized thief address via FHE.allow.
 */
contract NullCapAttacker is ZamaBscConfig {
    function stealBalanceHandle(address vault, address victim, address thief) external {
        euint64 handle = INullCapTarget(vault).balanceOf(victim);
        FHE.allow(handle, thief);
    }

    function stealReceiptHandle(address vault, bytes32 receiptId, address thief) external {
        (, , , , , euint64 settledAmount, ) = INullCapTarget(vault).getReceipt(receiptId);
        FHE.allow(settledAmount, thief);
    }

    function stealPolicyHandle(address vault, address agent, address thief) external {
        (euint64 budgetCap, , , ) = INullCapTarget(vault).getAgentPolicyEncrypted(agent);
        FHE.allow(budgetCap, thief);
    }
}
