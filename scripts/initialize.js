#!/usr/bin/env node

/**
 * Initialize Solana WalletRegistry Contract (JavaScript)
 * 
 * This script initializes the deployed WalletRegistry contract using Anchor.
 * 
 * Prerequisites:
 *   - npm install @coral-xyz/anchor @solana/web3.js @solana/spl-token
 *   - Contract deployed and IDL available
 *   - Owner wallet has SOL for transaction fees
 * 
 * Usage:
 *   node scripts/initialize.js
 *   node scripts/initialize.js --network devnet
 *   node scripts/initialize.js --program-id <PROGRAM_ID>
 *   node scripts/initialize.js --keypair ~/.config/solana/id.json
 *   node scripts/initialize.js --usdt-mint <MINT_ADDRESS>
 */

const anchor = require('@coral-xyz/anchor');
const { PublicKey, Keypair, SystemProgram, Connection, clusterApiUrl } = require('@solana/web3.js');
const fs = require('fs');
const path = require('path');
require('dotenv').config();

// Configuration
const DEFAULT_NETWORK = process.env.SOLANA_NETWORK || 'devnet';
const DEFAULT_PROGRAM_ID = process.env.SOLANA_CONTRACT_ADDRESS || 'BPyPGZZ4Ckxeypa1bTEHd1XS6kEiu1hDrWzFcBD5M6aG';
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
    rpcUrl: ''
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

async function initializeContract() {
  console.log('\n🚀 Initializing Solana WalletRegistry Contract...\n');

  const args = parseArgs();

  console.log('📋 Configuration:');
  console.log(`   Network:      ${args.network}`);
  console.log(`   Program ID:   ${args.programId}`);
  console.log(`   Owner:        ${args.ownerKeypair}`);
  console.log(`   USDT Mint:    ${args.usdtMint}`);
  console.log(`   RPC URL:      ${args.rpcUrl}\n`);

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
    // Use process.cwd() to get the solana directory (where script is run from)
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
    
    // Log IDL info for debugging
    console.log(`   IDL version: ${idl.version || 'unknown'}`);
    console.log(`   IDL name: ${idl.name || 'unknown'}`);
    console.log(`   Accounts count: ${idl.accounts.length}`);
    console.log('   ✅ IDL validated - Registry account found');
    
    // Check if we need to rebuild - the IDL might be from an old contract version
    console.log('\n⚠️  IMPORTANT: If you get a "size" error, you need to rebuild and redeploy!');
    console.log('   The contract code was updated to use a PDA, but the IDL might be from the old version.\n');

    // Create provider
    const wallet = new anchor.Wallet(ownerKeypair);
    const provider = new anchor.AnchorProvider(
      connection,
      wallet,
      { commitment: 'confirmed' }
    );
    anchor.setProvider(provider);

    // Create program instance
    // Ensure IDL has programId set
    if (!idl.metadata) {
      idl.metadata = {};
    }
    idl.metadata.address = programId.toString();
    
    // Create program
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
        console.error('   Anchor cannot read account size information from the IDL.');
        console.error('\n   Possible causes:');
        console.error('   1. IDL file is corrupted or incomplete');
        console.error('   2. Contract was updated but IDL wasn\'t regenerated');
        console.error('   3. IDL version mismatch with Anchor version');
        console.error('   4. Account type definition is missing size information');
        console.error('\n   Solution:');
        console.error('   1. Delete target directory:');
        console.error('      Windows: rmdir /s /q target');
        console.error('      Linux/Mac: rm -rf target');
        console.error('   2. Rebuild: anchor build');
        console.error('   3. Verify IDL exists and is valid');
        console.error('   4. Then run this script again\n');
      } else {
        console.error('\n💡 Troubleshooting:');
        console.error('   1. Check IDL file exists and is valid JSON');
        console.error('   2. Verify Anchor version matches (0.32.1)');
        console.error('   3. Try rebuilding: anchor build\n');
      }
      throw programError;
    }

    // Derive registry PDA
    // The registry account should be a PDA for deterministic addressing
    // Seeds: [b"registry"]
    console.log('🔑 Deriving registry PDA...');
    const [registryPda, bump] = PublicKey.findProgramAddressSync(
      [Buffer.from('registry')],
      programId
    );
    console.log(`   Registry PDA: ${registryPda.toString()}`);
    console.log(`   Bump: ${bump}\n`);

    // Check if already initialized
    console.log('🔍 Checking if contract is already initialized...');
    try {
      // Check if account exists first
      const accountInfo = await connection.getAccountInfo(registryPda);
      if (accountInfo && accountInfo.data) {
        // Account exists, try to fetch it
        try {
          const registryAccount = await program.account.Registry.fetch(registryPda);
          console.log('⚠️  Contract is already initialized!');
          console.log(`   Owner: ${new PublicKey(registryAccount.owner).toString()}`);
          console.log(`   USDT Mint: ${new PublicKey(registryAccount.usdtMint).toString()}`);
          console.log(`   Total Registrations: ${registryAccount.totalRegistrations.toString()}\n`);
          
          const shouldContinue = process.argv.includes('--force');
          if (!shouldContinue) {
            console.log('💡 Use --force flag to reinitialize (this will fail if already initialized)\n');
            return;
          }
        } catch (fetchError) {
          console.log('⚠️  Account exists but could not be parsed. It may be corrupted or from a different version.');
          console.log('   Proceeding with initialization...\n');
        }
      } else {
        console.log('✅ Contract not yet initialized. Proceeding...\n');
      }
    } catch (error) {
      // If account doesn't exist, that's fine - we'll initialize it
      if (error.message && (
          error.message.includes('Account does not exist') || 
          error.message.includes('Invalid account data') ||
          error.message.includes('size')
      )) {
        console.log('✅ Contract not yet initialized. Proceeding...\n');
      } else {
        console.error('Error checking initialization status:', error.message);
        throw error;
      }
    }

    // Initialize
    console.log('📝 Initializing contract...');
    const usdtMint = new PublicKey(args.usdtMint);

    // Initialize with PDA
    // The registry account is now a PDA with seeds [b"registry"]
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
        console.error('   1. The contract code was updated (added PDA seeds) but not redeployed');
        console.error('   2. The deployed contract doesn\'t match the IDL');
        console.error('   3. Anchor cannot determine account size from the IDL');
        console.error('\n   ⚠️  IMPORTANT: You need to rebuild and redeploy!');
        console.error('\n   Solution:');
        console.error('   1. cd contracts/solana');
        console.error('   2. anchor build');
        console.error('   3. anchor deploy --provider.cluster devnet');
        console.error('   4. Then run this script again\n');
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
      
      console.log('✅ Contract initialized successfully!\n');
      console.log('📊 Registry Details:');
      console.log(`   Registry PDA: ${registryPda.toString()}`);
      console.log(`   Owner: ${new PublicKey(registryAccount.owner).toString()}`);
      console.log(`   USDT Mint: ${new PublicKey(registryAccount.usdtMint).toString()}`);
      console.log(`   Total Registrations: ${registryAccount.totalRegistrations.toString()}\n`);
    } catch (verifyError) {
      console.log('⚠️  Could not verify initialization immediately.');
      console.log('   The transaction was successful, but account data may not be available yet.');
      console.log('   Please check the account on Solana Explorer to confirm.\n');
      if (verifyError.message) {
        console.log(`   Error: ${verifyError.message}\n`);
      }
    }

    console.log('📋 View on Explorer:');
    console.log(`   Transaction: https://explorer.solana.com/tx/${txSignature}?cluster=${args.network}`);
    console.log(`   Registry: https://explorer.solana.com/address/${registryPda.toString()}?cluster=${args.network}\n`);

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
    console.error('   5. Verify USDT mint address is correct for your network\n');
    throw error;
  }
}

// Run initialization
initializeContract()
  .then(() => {
    console.log('✅ Initialization completed successfully!\n');
    process.exit(0);
  })
  .catch((error) => {
    console.error('\n❌ Fatal error:', error.message);
    process.exit(1);
  });
