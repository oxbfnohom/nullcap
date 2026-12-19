// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

interface IVaultWrapTarget {
    function wrapERC20(uint64 amount) external;
}

/**
 * @title ReentrantMockToken
 * @notice Adversarial ERC-20 token used solely in tests to attempt reentrancy into NullCapVault.wrapERC20.
 */
contract ReentrantMockToken {
    string public constant name = "Reentrant USDT";
    string public constant symbol = "rUSDT";
    uint8 public constant decimals = 6;

    mapping(address => uint256) public balanceOf;
    mapping(address => mapping(address => uint256)) public allowance;

    address public targetVault;
    bool public attackActive;

    function mint(address to, uint256 amount) external {
        balanceOf[to] += amount;
    }

    function approve(address spender, uint256 amount) external returns (bool) {
        allowance[msg.sender][spender] = amount;
        return true;
    }

    function armAttack(address vault, bool active) external {
        targetVault = vault;
        attackActive = active;
    }

    function transfer(address to, uint256 amount) external returns (bool) {
        require(balanceOf[msg.sender] >= amount, "insufficient");
        balanceOf[msg.sender] -= amount;
        balanceOf[to] += amount;
        return true;
    }

    function transferFrom(address from, address to, uint256 amount) external returns (bool) {
        require(allowance[from][msg.sender] >= amount, "allowance");
        require(balanceOf[from] >= amount, "balance");
        allowance[from][msg.sender] -= amount;
        balanceOf[from] -= amount;
        balanceOf[to] += amount;

        if (attackActive && targetVault != address(0)) {
            attackActive = false;
            IVaultWrapTarget(targetVault).wrapERC20(1);
        }
        return true;
    }
}
