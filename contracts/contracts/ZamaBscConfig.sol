// SPDX-License-Identifier: BSD-3-Clause-Clear
pragma solidity ^0.8.24;

import {FHE} from "@fhevm/solidity/lib/FHE.sol";
import {CoprocessorConfig} from "@fhevm/solidity/lib/Impl.sol";
import {ZamaConfig} from "@fhevm/solidity/config/ZamaConfig.sol";

/**
 * @title ZamaBscConfig
 * @notice Configures the Zama FHEVM coprocessor for BNB Smart Chain Testnet (chainId 97),
 *         BNB Smart Chain Mainnet (chainId 56), and local Hardhat FHEVM testing (chainId 31337).
 * @dev Coprocessor addresses match official Zama Protocol BSC Testnet (97) & Mainnet (56) deployments
 *      using the FHEVM Solidity library (0.11.1; verified live via 16 BSC Testnet Chain 97 TXs + Sourcify exact_match).
 */
abstract contract ZamaBscConfig {
    error UnsupportedBscFhevmChain(uint256 chainId);

    constructor() {
        if (block.chainid == 97) {
            // Zama Protocol official BSC Testnet deployment (chainId = 97)
            FHE.setCoprocessor(
                CoprocessorConfig({
                    ACLAddress: 0x9Adac873Ae2f737AF011f0778305Cff0B220ac36,
                    CoprocessorAddress: 0x24f6bBCd97E2FE90E43cb9C32B89A9828d8Ece08,
                    KMSVerifierAddress: 0x1F7CAD0c05fDED5F988683AdfDB4F242b310cdcB
                })
            );
        } else if (block.chainid == 56) {
            // Zama Protocol official BSC Mainnet deployment (chainId = 56)
            FHE.setCoprocessor(
                CoprocessorConfig({
                    ACLAddress: 0xf54F39596A0CADd7b6f3611053e710CC334f5bc9,
                    CoprocessorAddress: 0x2bD8708Aab9DE5D65f52E351893878e4D6a0db25,
                    KMSVerifierAddress: 0x38956e8Cf7Fd93C1EC70740b14Ba81CB75cFa06F
                })
            );
        } else if (block.chainid == 31337) {
            FHE.setCoprocessor(ZamaConfig.getEthereumCoprocessorConfig());
        } else {
            revert UnsupportedBscFhevmChain(block.chainid);
        }
    }

    function confidentialProtocolId() public view returns (uint256) {
        if (block.chainid == 56) return 1;
        if (block.chainid == 97) return 10001;
        if (block.chainid == 31337) return type(uint256).max;
        return 0;
    }
}
