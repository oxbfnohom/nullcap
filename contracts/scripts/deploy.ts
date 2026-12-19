import { ethers } from "hardhat";
import * as fs from "fs";
import * as path from "path";

async function main() {
  const [deployer] = await ethers.getSigners();
  const network = await ethers.provider.getNetwork();
  const balance = await ethers.provider.getBalance(deployer.address);

  console.log("Deploying NullCap Protocol (MockUSDT + NullCapVault)...");
  console.log("  Network:", network.name, `(chainId: ${network.chainId})`);
  console.log("  Deployer:", deployer.address);
  console.log("  Balance:", ethers.formatEther(balance), "BNB");

  const UsdtFactory = await ethers.getContractFactory("MockUSDT");
  const usdt = await UsdtFactory.deploy();
  await usdt.waitForDeployment();
  const usdtAddress = await usdt.getAddress();
  console.log("MockUSDT deployed at:", usdtAddress);

  const VaultFactory = await ethers.getContractFactory("NullCapVault");
  const vault = await VaultFactory.deploy(usdtAddress);
  await vault.waitForDeployment();
  const vaultAddress = await vault.getAddress();
  const protocolId = await vault.confidentialProtocolId();

  console.log("NullCapVault deployed at:", vaultAddress);
  console.log("Zama Confidential Protocol ID:", protocolId.toString());

  const outDir = path.join(__dirname, "..", "deployments");
  fs.mkdirSync(outDir, { recursive: true });
  const outPath = path.join(outDir, `chain-${network.chainId}.json`);
  fs.writeFileSync(
    outPath,
    JSON.stringify(
      {
        network: network.name,
        chainId: Number(network.chainId),
        deployer: deployer.address,
        contracts: {
          MockUSDT: usdtAddress,
          NullCapVault: vaultAddress,
        },
        confidentialProtocolId: protocolId.toString(),
        deployedAt: new Date().toISOString(),
      },
      null,
      2
    )
  );
  console.log("Deployment manifest written to:", outPath);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
