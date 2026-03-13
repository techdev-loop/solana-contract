#!/usr/bin/env node

/**
 * Initialize Registry Account
 * 
 * This script specifically initializes the registry PDA account for the WalletRegistry program.
 * 
 * Prerequisites:
 *   - Contract deployed
 *   - IDL available (run 'anchor build')
 *   - Owner wallet has SOL for transaction fees
 *   - USDT mint address for your network
 * 
 * Usage:
 *   node scripts/initialize-registry.js
 *   node scripts/initialize-registry.js --program-id <PROGRAM_ID> --registry <REGISTRY_ADDRESS>
 *   node scripts/initialize-registry.js --network devnet --usdt-mint <MINT_ADDRESS>
 */

const anchor = require('@coral-xyz/anchor');
const { PublicKey, Keypair, SystemProgram, Connection, clusterApiUrl } = require('@solana/web3.js');
const fs = require('fs');
const path = require('path');
require('dotenv').config();

// Configuration
const DEFAULT_NETWORK = process.env.SOLANA_NETWORK || 'devnet';
const DEFAULT_PROGRAM_ID = process.env.SOLANA_CONTRACT_ADDRESS || 'HZjfB328WxrsqkTw8T6QQzyCjFkDUT8fgWkW65S2799X';
const DEFAULT_OWNER_KEYPAIR = process.env.SOLANA_KEYPAIR || 
  path.join(process.env.HOME || process.env.USERPROFILE || '', '.config/solana/id.json');

// USDT Mint Addresses
const USDT_MINTS = {
  devnet: process.env.SOLANA_DEVNET_USDT_MINT || '4zMMC9srt5Ri5X14GAgXhaHii3GnPAEERYPJgZJDncDU',
  'mainnet-beta': 'Es9vMFrzaCERmJfrF4H2FYD4KCoNkY11McCe8BenwNYB'
};

// RPC URLs
const RPC_URLS = {
  devnet: process.env.SOLANA_RPC_URL || clusterApiUrl('devnet'),
  'mainnet-beta': process.env.SOLANA_RPC_URL || clusterApiUrl('mainnet-beta')
};

function parseArgs() {
  const args = {
    network: DEFAULT_NETWORK,
    programId: DEFAULT_PROGRAM_ID,
    ownerKeypair: DEFAULT_OWNER_KEYPAIR,
    usdtMint: '',
    rpcUrl: '',
    registryAddress: null,
    force: false
  };

  for (let i = 0; i < process.argv.length; i++) {
    if (process.argv[i] === '--network' && process.argv[i + 1]) {
      args.network = process.argv[i + 1];
    } else if (process.argv[i] === '--program-id' && process.argv[i + 1]) {
      args.programId = process.argv[i + 1];
    } else if (process.argv[i] === '--keypair' && process.argv[i + 1]) {
      args.ownerKeypair = process.argv[i + 1];
    } else if (process.argv[i] === '--usdt-mint' && process.argv[i + 1]) {
      args.usdtMint = process.argv[i + 1];
    } else if (process.argv[i] === '--rpc-url' && process.argv[i + 1]) {
      args.rpcUrl = process.argv[i + 1];
    } else if (process.argv[i] === '--registry' && process.argv[i + 1]) {
      args.registryAddress = process.argv[i + 1];
    } else if (process.argv[i] === '--force') {
      args.force = true;
    }
  }

  // Set defaults
  if (!args.usdtMint) {
    args.usdtMint = USDT_MINTS[args.network] || USDT_MINTS['mainnet-beta'];
  }
  if (!args.rpcUrl) {
    args.rpcUrl = RPC_URLS[args.network] || RPC_URLS['mainnet-beta'];
  }

  return args;
}

async function initializeRegistry() {
  console.log('\n🚀 Initializing Registry Account...\n');

  const args = parseArgs();

  console.log('📋 Configuration:');
  console.log(`   Network:      ${args.network}`);
  console.log(`   Program ID:   ${args.programId}`);
  console.log(`   Owner:        ${args.ownerKeypair}`);
  console.log(`   USDT Mint:    ${args.usdtMint}`);
  console.log(`   RPC URL:      ${args.rpcUrl}`);
  if (args.registryAddress) {
    console.log(`   Registry:     ${args.registryAddress} (provided)`);
  }
  console.log('');

  try {
    // Load owner keypair
    if (!fs.existsSync(args.ownerKeypair)) {
      throw new Error(`Owner keypair not found at: ${args.ownerKeypair}`);
    }

    const ownerKeypairData = JSON.parse(fs.readFileSync(args.ownerKeypair, 'utf-8'));
    const ownerKeypair = Keypair.fromSecretKey(Uint8Array.from(ownerKeypairData));
    const ownerPubkey = ownerKeypair.publicKey;

    console.log(`👤 Owner: ${ownerPubkey.toString()}\n`);

    // Connect to cluster
    console.log('📡 Connecting to cluster...');
    const connection = new Connection(args.rpcUrl, 'confirmed');
    const balance = await connection.getBalance(ownerPubkey);
    const balanceSOL = balance / 1e9;

    console.log(`💰 Balance: ${balanceSOL} SOL`);

    if (balanceSOL < 0.1) {
      if (args.network === 'devnet') {
        console.log('💸 Requesting airdrop...');
        const signature = await connection.requestAirdrop(ownerPubkey, 2 * 1e9);
        await connection.confirmTransaction(signature);
        console.log('✅ Airdrop received\n');
      } else {
        throw new Error('Insufficient balance. Please fund your wallet.');
      }
    }

    // Load program
    console.log('📦 Loading program...');
    const programId = new PublicKey(args.programId);
    
    // Load IDL
    const idlPath = path.join(process.cwd(), 'target/idl/wallet_registry.json');
    if (!fs.existsSync(idlPath)) {
      throw new Error(`IDL not found at ${idlPath}. Please run 'anchor build' first.`);
    }
    
    console.log(`   IDL loaded from: ${idlPath}`);

    let idlJson;
    try {
      idlJson = JSON.parse(fs.readFileSync(idlPath, 'utf-8'));
    } catch (parseError) {
      throw new Error(`Failed to parse IDL file: ${parseError.message}. Please rebuild: anchor build`);
    }
    
    const idl = idlJson;

    // Validate IDL structure
    if (!idl.accounts || !Array.isArray(idl.accounts)) {
      throw new Error('IDL is missing accounts array. Please rebuild: anchor build');
    }
    
    // Check if Registry account exists in IDL
    const registryAccountDef = idl.accounts.find(acc => acc.name === 'Registry');
    if (!registryAccountDef) {
      throw new Error('Registry account not found in IDL. Please rebuild: anchor build');
    }
    
    console.log('   ✅ IDL validated - Registry account found\n');

    // Create provider
    const wallet = new anchor.Wallet(ownerKeypair);
    const provider = new anchor.AnchorProvider(
      connection,
      wallet,
      { commitment: 'confirmed' }
    );
    anchor.setProvider(provider);

    // Create program instance
    if (!idl.metadata) {
      idl.metadata = {};
    }
    idl.metadata.address = programId.toString();
    
    let program;
    try {
      console.log('   Creating program instance...');
      program = new anchor.Program(idl, programId, provider);
      console.log(`✅ Program loaded: ${programId.toString()}\n`);
    } catch (programError) {
      console.error('\n❌ Failed to create program instance');
      const errorMsg = programError.message || programError.toString() || 'Unknown error';
      console.error('   Error:', errorMsg);
      
      if (errorMsg.includes('size') || errorMsg.includes('undefined') || errorMsg.includes('Cannot read properties')) {
        console.error('\n💡 This error means the IDL structure is invalid or incomplete.');
        console.error('   Solution: Run "anchor build" to regenerate the IDL.\n');
      }
      throw programError;
    }

    // Derive registry PDA
    console.log('🔑 Deriving registry PDA...');
    const [derivedPda, bump] = PublicKey.findProgramAddressSync(
      [Buffer.from('registry')],
      programId
    );
    console.log(`   Derived PDA: ${derivedPda.toString()}`);
    console.log(`   Bump: ${bump}\n`);

    // Check if registry address was provided
    let registryPda = derivedPda;
    if (args.registryAddress) {
      console.log('🔍 Verifying provided registry address...');
      const providedAddress = new PublicKey(args.registryAddress);
      console.log(`   Provided: ${providedAddress.toString()}`);
      console.log(`   Derived:  ${derivedPda.toString()}\n`);

      if (!providedAddress.equals(derivedPda)) {
        console.error('❌ ERROR: Provided registry address does NOT match the derived PDA!');
        console.error(`   Expected: ${derivedPda.toString()}`);
        console.error(`   Got:      ${providedAddress.toString()}\n`);
        console.error('💡 Registry addresses are PDAs (Program Derived Addresses)');
        console.error('   They are deterministically derived from the program ID and seeds.');
        console.error('   You cannot use an arbitrary address - it must be the derived PDA.\n');
        console.error('   The correct registry address for your program is:');
        console.error(`   ${derivedPda.toString()}\n`);
        throw new Error('Registry address mismatch');
      }
      
      console.log('✅ Provided registry address matches the derived PDA!\n');
      registryPda = providedAddress;
    }

    // Check if already initialized
    console.log('🔍 Checking if registry is already initialized...');
    try {
      const accountInfo = await connection.getAccountInfo(registryPda);
      if (accountInfo && accountInfo.data && accountInfo.data.length >= 8) {
        // Account exists, try to fetch it
        try {
          const registryAccount = await program.account.Registry.fetch(registryPda);
          console.log('⚠️  Registry is already initialized!');
          console.log(`   Owner: ${new PublicKey(registryAccount.owner).toString()}`);
          console.log(`   USDT Mint: ${new PublicKey(registryAccount.usdtMint).toString()}`);
          console.log(`   Total Registrations: ${registryAccount.totalRegistrations.toString()}\n`);
          
          if (!args.force) {
            console.log('💡 Registry is already initialized. Use --force to reinitialize (not recommended).\n');
            return;
          }
          console.log('⚠️  --force flag detected. Attempting to reinitialize...\n');
        } catch (fetchError) {
          console.log('⚠️  Account exists but could not be parsed. It may be corrupted.');
          console.log('   Proceeding with initialization...\n');
        }
      } else {
        console.log('✅ Registry not yet initialized. Proceeding...\n');
      }
    } catch (error) {
      // If account doesn't exist, that's fine - we'll initialize it
      if (error.message && (
          error.message.includes('Account does not exist') || 
          error.message.includes('Invalid account data') ||
          error.message.includes('size')
      )) {
        console.log('✅ Registry not yet initialized. Proceeding...\n');
      } else {
        console.error('Error checking initialization status:', error.message);
        throw error;
      }
    }

    // Initialize
    console.log('📝 Initializing registry account...');
    const usdtMint = new PublicKey(args.usdtMint);

    console.log('   Preparing initialization transaction...');
    console.log(`   Registry PDA: ${registryPda.toString()}`);
    console.log(`   Owner: ${ownerPubkey.toString()}`);
    console.log(`   USDT Mint: ${usdtMint.toString()}\n`);
    
    let txSignature;
    try {
      txSignature = await program.methods
        .initialize(usdtMint)
        .accounts({
          registry: registryPda,
          owner: ownerPubkey,
          systemProgram: SystemProgram.programId,
        })
        .rpc();
    } catch (initError) {
      console.error('\n❌ Initialization failed!');
      const errorMsg = initError.message || initError.toString() || 'Unknown error';
      console.error('   Error:', errorMsg);
      
      if (initError.logs && Array.isArray(initError.logs)) {
        console.error('\n📋 Program Logs:');
        initError.logs.forEach(log => console.error(`   ${log}`));
      }
      
      // Check for size-related errors
      const isSizeError = errorMsg.includes('size') || 
                         errorMsg.includes('undefined') ||
                         errorMsg.includes('Cannot read properties');
      
      if (isSizeError) {
        console.error('\n💡 This error typically means:');
        console.error('   1. The contract code was updated but not redeployed');
        console.error('   2. The deployed contract doesn\'t match the IDL');
        console.error('   3. Anchor cannot determine account size from the IDL');
        console.error('\n   Solution:');
        console.error('   1. cd contracts/solana');
        console.error('   2. anchor build');
        console.error('   3. anchor deploy --provider.cluster devnet');
        console.error('   4. Then run this script again\n');
      } else if (errorMsg.includes('already in use')) {
        console.error('\n💡 Registry account already exists and is initialized.');
        console.error('   If you need to reinitialize, you must close the account first.\n');
      } else {
        console.error('\n💡 Troubleshooting:');
        console.error('   1. Ensure the contract is deployed');
        console.error('   2. Check that the program ID matches');
        console.error('   3. Verify you have sufficient SOL balance');
        console.error('   4. Check the IDL matches the deployed contract\n');
      }
      throw initError;
    }

    console.log(`✅ Transaction signature: ${txSignature}\n`);

    // Confirm transaction
    console.log('⏳ Confirming transaction...');
    await connection.confirmTransaction(txSignature, 'confirmed');
    console.log('✅ Transaction confirmed!\n');

    // Verify initialization
    console.log('🔍 Verifying initialization...');
    try {
      // Wait a bit for the account to be available
      await new Promise(resolve => setTimeout(resolve, 2000));
      
      const registryAccount = await program.account.Registry.fetch(registryPda);
      
      console.log('✅ Registry initialized successfully!\n');
      console.log('📊 Registry Details:');
      console.log(`   Registry PDA: ${registryPda.toString()}`);
      console.log(`   Owner: ${new PublicKey(registryAccount.owner).toString()}`);
      console.log(`   USDT Mint: ${new PublicKey(registryAccount.usdtMint).toString()}`);
      console.log(`   Total Registrations: ${registryAccount.totalRegistrations.toString()}\n`);

      console.log('📋 View on Explorer:');
      console.log(`   Transaction: https://explorer.solana.com/tx/${txSignature}?cluster=${args.network}`);
      console.log(`   Registry: https://explorer.solana.com/address/${registryPda.toString()}?cluster=${args.network}\n`);

    } catch (verifyError) {
      console.log('⚠️  Could not verify initialization immediately.');
      console.log('   The transaction was successful, but account data may not be available yet.');
      console.log('   Please check the account on Solana Explorer to confirm.\n');
      if (verifyError.message) {
        console.log(`   Error: ${verifyError.message}\n`);
      }
    }

  } catch (error) {
    console.error('\n❌ Error:', error.message);
    if (error.logs) {
      console.error('\n📋 Program Logs:');
      error.logs.forEach(log => console.error(`   ${log}`));
    }
    console.error('\nTroubleshooting:');
    console.error('   1. Ensure the contract is deployed');
    console.error('   2. Check your keypair path is correct');
    console.error('   3. Verify you have sufficient SOL balance');
    console.error('   4. Ensure IDL file exists (run anchor build)');
    console.error('   5. Verify USDT mint address is correct for your network');
    console.error('   6. Verify registry address matches the derived PDA\n');
    throw error;
  }
}

// Run initialization
initializeRegistry()
  .then(() => {
    console.log('✅ Registry initialization completed successfully!\n');
    process.exit(0);
  })
  .catch((error) => {
    console.error('\n❌ Fatal error:', error.message);
    process.exit(1);
  });
