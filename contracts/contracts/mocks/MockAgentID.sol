// SPDX-License-Identifier: MIT
pragma solidity 0.8.28;

/**
 * @title MockAgentID
 * @notice TEST ONLY. Stand-in for the SPACE ID Agent ID contract on local Hardhat / BSC testnet.
 *         Anyone can grant or revoke an Agent ID; never deploy to mainnet.
 */
contract MockAgentID {
    mapping(address => uint256) private _balances;

    event AgentIDSet(address indexed account, uint256 balance);

    function balanceOf(address owner) external view returns (uint256) {
        return _balances[owner];
    }

    function grant(address account) external {
        _balances[account] = 1;
        emit AgentIDSet(account, 1);
    }

    function revoke(address account) external {
        _balances[account] = 0;
        emit AgentIDSet(account, 0);
    }
}
