// SPDX-License-Identifier: MIT
pragma solidity ^0.8.19;

/**
 * @title DonationContract
 * @dev Handles campaign donations on Ethereum blockchain
 *      Stores donor info, emits events, tracks funds per campaign
 */
contract DonationContract {

    // ─── Structs ───────────────────────────────────────────────────────────────

    struct Donation {
        address donor;       // Wallet address of the donor
        uint256 amount;      // Amount donated in wei
        uint256 timestamp;   // Block timestamp of donation
        string campaignId;   // MongoDB campaign ID (off-chain reference)
    }

    // ─── State Variables ────────────────────────────────────────────────────────

    address public owner;                                          // Contract deployer
    mapping(string => uint256) public campaignFunds;               // campaignId → total wei raised
    mapping(string => Donation[]) public campaignDonations;        // campaignId → list of donations
    mapping(address => string[]) public donorCampaigns;            // donor → list of campaign IDs donated to
    mapping(string => address) public campaignOwners;              // campaignId → creator wallet

    uint256 public platformFeePercent = 2;  // 2% platform fee
    uint256 public totalFeesCollected;      // Total fees accumulated

    // ─── Events ────────────────────────────────────────────────────────────────

    event DonationReceived(
        string indexed campaignId,
        address indexed donor,
        uint256 amount,
        uint256 timestamp
    );

    event CampaignRegistered(
        string indexed campaignId,
        address indexed owner
    );

    event FundsWithdrawn(
        string indexed campaignId,
        address indexed recipient,
        uint256 amount
    );

    // ─── Modifiers ─────────────────────────────────────────────────────────────

    modifier onlyOwner() {
        require(msg.sender == owner, "Only contract owner");
        _;
    }

    modifier campaignExists(string memory campaignId) {
        require(campaignOwners[campaignId] != address(0), "Campaign not registered");
        _;
    }

    // ─── Constructor ───────────────────────────────────────────────────────────

    constructor() {
        owner = msg.sender;
    }

    // ─── Functions ─────────────────────────────────────────────────────────────

    /**
     * @dev Register a new campaign (called by backend after MongoDB insert)
     * @param campaignId The MongoDB ObjectId as string
     * @param creatorWallet The Ethereum address of the campaign creator
     */
    function registerCampaign(string memory campaignId, address creatorWallet) external {
        require(campaignOwners[campaignId] == address(0), "Campaign already registered");
        require(creatorWallet != address(0), "Invalid creator address");
        campaignOwners[campaignId] = creatorWallet;
        emit CampaignRegistered(campaignId, creatorWallet);
    }

    /**
     * @dev Donate ETH to a campaign
     * @param campaignId The MongoDB campaign ID
     */
    function donate(string memory campaignId) external payable campaignExists(campaignId) {
        require(msg.value > 0, "Donation must be greater than 0");

        // Calculate platform fee
        uint256 fee = (msg.value * platformFeePercent) / 100;
        uint256 netAmount = msg.value - fee;

        // Record the donation
        campaignDonations[campaignId].push(Donation({
            donor: msg.sender,
            amount: netAmount,
            timestamp: block.timestamp,
            campaignId: campaignId
        }));

        // Update campaign total (net of fee)
        campaignFunds[campaignId] += netAmount;
        totalFeesCollected += fee;

        // Track donor history
        donorCampaigns[msg.sender].push(campaignId);

        emit DonationReceived(campaignId, msg.sender, netAmount, block.timestamp);
    }

    /**
     * @dev Campaign owner withdraws funds
     * @param campaignId The campaign to withdraw from
     */
    function withdrawFunds(string memory campaignId) external campaignExists(campaignId) {
        require(campaignOwners[campaignId] == msg.sender, "Only campaign owner can withdraw");
        uint256 amount = campaignFunds[campaignId];
        require(amount > 0, "No funds to withdraw");

        campaignFunds[campaignId] = 0;
        payable(msg.sender).transfer(amount);

        emit FundsWithdrawn(campaignId, msg.sender, amount);
    }

    /**
     * @dev Get all donations for a campaign
     */
    function getCampaignDonations(string memory campaignId)
        external view returns (Donation[] memory)
    {
        return campaignDonations[campaignId];
    }

    /**
     * @dev Get total raised for a campaign in wei
     */
    function getCampaignTotal(string memory campaignId) external view returns (uint256) {
        return campaignFunds[campaignId];
    }

    /**
     * @dev Get campaigns a donor has contributed to
     */
    function getDonorCampaigns(address donor) external view returns (string[] memory) {
        return donorCampaigns[donor];
    }

    /**
     * @dev Platform owner collects accumulated fees
     */
    function collectFees() external onlyOwner {
        uint256 amount = totalFeesCollected;
        totalFeesCollected = 0;
        payable(owner).transfer(amount);
    }

    /**
     * @dev Update platform fee (max 10%)
     */
    function updateFee(uint256 newFee) external onlyOwner {
        require(newFee <= 10, "Fee cannot exceed 10%");
        platformFeePercent = newFee;
    }

    // Allow contract to receive ETH
    receive() external payable {}
}
