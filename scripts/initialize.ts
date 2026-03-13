import * as anchor from "@coral-xyz/anchor";
import {
  Connection,
  Keypair,
  PublicKey,
  SystemProgram,
  clusterApiUrl,
} from "@solana/web3.js";
import * as fs from "fs";
import * as path from "path";
import * as dotenv from "dotenv";

dotenv.config();

function getArgValue(flag: string): string | undefined {
  const index = process.argv.indexOf(flag);
  if (index !== -1 && process.argv[index + 1]) {
    return process.argv[index + 1];
  }
  const prefix = `${flag}=`;
  const withEquals = process.argv.find((arg) => arg.startsWith(prefix));
  if (withEquals) {
    return withEquals.slice(prefix.length);
  }
  return undefined;
}

/* -----------------------------
   Configuration
------------------------------*/

const NETWORK = process.env.SOLANA_NETWORK || "devnet";

const RPC_URL =
  process.env.SOLANA_RPC_URL || clusterApiUrl(NETWORK as any);

const PROGRAM_ID = new PublicKey(
  process.env.SOLANA_CONTRACT_ADDRESS ||
    "4kAwaG8FAMKnhTqCHoVKRAwBdBfh7vsG54Z7CeaqagEc"
);

const OWNER_KEYPAIR_PATH =
  process.env.SOLANA_KEYPAIR ||
  path.join(process.env.HOME || "", ".config/solana/id.json");

const USDT_MINT = new PublicKey(
  process.env.SOLANA_DEVNET_USDT_MINT ||
    "G8vDrj3UxWVWFcvKE6tAYSwq7G6PSv164c58oVtfCoXC"
);

const REGISTRY_KEYPAIR_PATH =
  getArgValue("--registry-keypair") || process.env.REGISTRY_KEYPAIR;

const REGISTRY_ADDRESS =
  getArgValue("--registry-address") || process.env.REGISTRY_ADDRESS;

/* -----------------------------
   Main
------------------------------*/

async function main() {
  console.log("\n🚀 Initializing WalletRegistry\n");

  console.log("Network:", NETWORK);
  console.log("Program:", PROGRAM_ID.toString());
  console.log("RPC:", RPC_URL);
  console.log("");

  /* -----------------------------
     Load owner wallet
  ------------------------------*/

  if (!fs.existsSync(OWNER_KEYPAIR_PATH)) {
    throw new Error("Owner keypair not found");
  }

  const secret = JSON.parse(fs.readFileSync(OWNER_KEYPAIR_PATH, "utf8"));

  const owner = Keypair.fromSecretKey(Uint8Array.from(secret));

  console.log("Owner:", owner.publicKey.toString());

  /* -----------------------------
     Connection
  ------------------------------*/

  const connection = new Connection(RPC_URL, "confirmed");

  const balance = await connection.getBalance(owner.publicKey);

  console.log("Balance:", balance / 1e9, "SOL");

  if (balance < 0.1 * 1e9 && NETWORK === "devnet") {
    console.log("Requesting devnet airdrop...");

    const sig = await connection.requestAirdrop(owner.publicKey, 2e9);

    await connection.confirmTransaction(sig);

    console.log("Airdrop received\n");
  }

  /* -----------------------------
     Anchor Provider
  ------------------------------*/

  const wallet = new anchor.Wallet(owner);

  const provider = new anchor.AnchorProvider(connection, wallet, {
    commitment: "confirmed",
  });

  anchor.setProvider(provider);

  /* -----------------------------
     Load IDL
  ------------------------------*/

  const idlPath = path.join(
    process.cwd(),
    "target/idl/wallet_registry.json"
  );

  if (!fs.existsSync(idlPath)) {
    throw new Error("IDL not found. Run: anchor build");
  }

  const idl = JSON.parse(fs.readFileSync(idlPath, "utf8"));

  // Inject program id into IDL (required for new Anchor versions)
  idl.metadata = idl.metadata || {};
  idl.metadata.address = PROGRAM_ID.toString();

  /* -----------------------------
     Create Program
  ------------------------------*/

  const program = new anchor.Program(
    idl as anchor.Idl,
    provider
  );

  console.log("Program loaded\n");

  /* -----------------------------
     Create registry account
  ------------------------------*/

  let registry: Keypair;
  if (REGISTRY_KEYPAIR_PATH) {
    if (!fs.existsSync(REGISTRY_KEYPAIR_PATH)) {
      throw new Error(`Registry keypair not found: ${REGISTRY_KEYPAIR_PATH}`);
    }
    const registrySecret = JSON.parse(
      fs.readFileSync(REGISTRY_KEYPAIR_PATH, "utf8")
    );
    registry = Keypair.fromSecretKey(Uint8Array.from(registrySecret));
  } else {
    registry = Keypair.generate();
  }

  if (REGISTRY_ADDRESS) {
    const expectedRegistry = new PublicKey(REGISTRY_ADDRESS);
    if (!registry.publicKey.equals(expectedRegistry)) {
      throw new Error(
        `Registry keypair/address mismatch. Expected ${expectedRegistry.toString()}, got ${registry.publicKey.toString()}`
      );
    }
  }

  console.log("Registry Account:", registry.publicKey.toString());

  /* -----------------------------
     Initialize contract
  ------------------------------*/

  console.log("\n📝 Sending initialize transaction...\n");

  const tx = await (program.methods as any)
    .initialize(USDT_MINT)
    .accounts({
      registry: registry.publicKey,
      owner: owner.publicKey,
      systemProgram: SystemProgram.programId,
    })
    .signers([registry])
    .rpc();

  console.log("Transaction Signature:", tx);

  await connection.confirmTransaction(tx);

  console.log("\n✅ Transaction confirmed\n");

  /* -----------------------------
     Fetch registry account
  ------------------------------*/

  const account = await (program.account as any).registry.fetch(
    registry.publicKey
  );

  console.log("Registry Initialized:");
  console.log("Owner:", account.owner.toString());
  console.log("USDT Mint:", account.usdtMint.toString());
  console.log(
    "Total Registrations:",
    account.totalRegistrations.toString()
  );

  console.log("\nExplorer:");

  console.log(
    `https://explorer.solana.com/tx/${tx}?cluster=${NETWORK}`
  );

  console.log(
    `https://explorer.solana.com/address/${registry.publicKey}?cluster=${NETWORK}`
  );

  console.log("\n🎉 Initialization Complete\n");
}

main().catch((err) => {
  console.error("\n❌ Error:", err);
  process.exit(1);
});