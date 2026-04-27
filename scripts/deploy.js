// scripts/deploy.js
// Run with: npx hardhat run scripts/deploy.js --network localhost

const hre = require("hardhat");
const fs = require("fs");
const path = require("path");

async function main() {
  console.log("🚀 Deploying DonationContract...");

  const [deployer] = await hre.ethers.getSigners();
  console.log("Deploying with account:", deployer.address);
  console.log("Account balance:", (await deployer.provider.getBalance(deployer.address)).toString());

  // Deploy contract
  const DonationContract = await hre.ethers.getContractFactory("DonationContract");
  const contract = await DonationContract.deploy();
  await contract.waitForDeployment();

  const contractAddress = await contract.getAddress();
  console.log("✅ DonationContract deployed at:", contractAddress);

  // Save address + ABI for frontend & backend
  const artifact = await hre.artifacts.readArtifact("DonationContract");

  const deployInfo = {
    address: contractAddress,
    abi: artifact.abi,
    network: hre.network.name,
    deployedAt: new Date().toISOString()
  };

  // Write to frontend JS folder
  const frontendPath = path.join(__dirname, "../frontend/js/contract_info.json");
  fs.writeFileSync(frontendPath, JSON.stringify(deployInfo, null, 2));
  console.log("📄 Contract info saved to frontend/js/contract_info.json");

  // Write to backend folder
  const backendPath = path.join(__dirname, "../backend/contract_info.json");
  fs.writeFileSync(backendPath, JSON.stringify(deployInfo, null, 2));
  console.log("📄 Contract info saved to backend/contract_info.json");
}

main().catch((error) => {
  console.error(error);
  process.exitcode = 1;
});
