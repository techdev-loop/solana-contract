import * as anchor from "@coral-xyz/anchor";
import { Connection, Keypair, PublicKey, SystemProgram, clusterApiUrl } from "@solana/web3.js";
import { TOKEN_2022_PROGRAM_ID } from "@solana/spl-token";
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

const NETWORK = process.env.SOLANA_NETWORK || "devnet";
const RPC_URL = process.env.SOLANA_RPC_URL || clusterApiUrl(NETWORK as any);
const PROGRAM_ID = new PublicKey(
  process.env.SOLANA_CONTRACT_ADDRESS || "4kAwaG8FAMKnhTqCHoVKRAwBdBfh7vsG54Z7CeaqagEc"
);
const OWNER_KEYPAIR_PATH =
  process.env.SOLANA_KEYPAIR || path.join(process.env.HOME || "", ".config/solana/id.json");
const REGISTRY_ADDRESS = getArgValue("--registry") || process.env.SOLANA_REGISTRY_ADDRESS;
const USDT_MINT = new PublicKey(
  getArgValue("--usdt-mint") ||
    process.env.SOLANA_USDT_MINT ||
    process.env.SOLANA_DEVNET_USDT_MINT ||
    "G8vDrj3UxWVWFcvKE6tAYSwq7G6PSv164c58oVtfCoXC"
);
const TOKEN_PROGRAM = new PublicKey("TokenkegQfeZyiNwAJbNbGKPFXCWuBvf9Ss623VQ5DA");

async function main() {
  if (!REGISTRY_ADDRESS) {
    throw new Error("Missing registry address. Use --registry <PUBKEY> or set SOLANA_REGISTRY_ADDRESS.");
  }
  if (!fs.existsSync(OWNER_KEYPAIR_PATH)) {
    throw new Error(`Owner keypair not found: ${OWNER_KEYPAIR_PATH}`);
  }

  const ownerSecret = JSON.parse(fs.readFileSync(OWNER_KEYPAIR_PATH, "utf8"));
  const owner = Keypair.fromSecretKey(Uint8Array.from(ownerSecret));
  const registry = new PublicKey(REGISTRY_ADDRESS);

  const connection = new Connection(RPC_URL, "confirmed");
  const provider = new anchor.AnchorProvider(connection, new anchor.Wallet(owner), {
    commitment: "confirmed",
  });
  anchor.setProvider(provider);

  const idlPath = path.join(process.cwd(), "target/idl/wallet_registry.json");
  if (!fs.existsSync(idlPath)) {
    throw new Error("IDL not found. Run: anchor build");
  }
  const idl = JSON.parse(fs.readFileSync(idlPath, "utf8"));
  idl.metadata = idl.metadata || {};
  idl.metadata.address = PROGRAM_ID.toString();

  const program = new anchor.Program(idl as anchor.Idl, provider);
  const [registryUsdtAccount] = PublicKey.findProgramAddressSync(
    [Buffer.from("registry"), USDT_MINT.toBuffer()],
    PROGRAM_ID
  );

  console.log("Program:", PROGRAM_ID.toString());
  console.log("Registry:", registry.toString());
  console.log("USDT Mint:", USDT_MINT.toString());
  console.log("Token Program:", TOKEN_PROGRAM.toString());
  console.log("Registry USDT PDA:", registryUsdtAccount.toString());

  const tx = await (program.methods as any)
    .initializeRegistryUsdtAccount()
    .accounts({
      registry,
      owner: owner.publicKey,
      usdtMint: USDT_MINT,
      registryUsdtAccount,
      tokenProgram: TOKEN_PROGRAM,
      systemProgram: SystemProgram.programId,
    })
    .rpc();

  console.log("Transaction:", tx);
  console.log(
    `Explorer: https://explorer.solana.com/tx/${tx}?cluster=${NETWORK === "mainnet-beta" ? "mainnet" : NETWORK}`
  );
}

main().catch((err) => {
  console.error("Error:", err?.message || err);
  process.exit(1);
});
