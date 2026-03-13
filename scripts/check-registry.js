#!/usr/bin/env node

/**
 * Check Registry Account Status
 * 
 * This script checks if the registry account is properly initialized
 * and can be deserialized by Anchor.
 * 
 * Usage:
 *   node scripts/check-registry.js --program-id <PROGRAM_ID> --registry <REGISTRY_ADDRESS>
 */

const anchor = require('@coral-xyz/anchor');
const { PublicKey, Connection, clusterApiUrl } = require('@solana/web3.js');
const fs = require('fs');
const path = require('path');
require('dotenv').config();

// Configuration
const DEFAULT_NETWORK = process.env.SOLANA_NETWORK || 'devnet';
const DEFAULT_PROGRAM_ID = process.env.SOLANA_CONTRACT_ADDRESS || 'BPyPGZZ4Ckxeypa1bTEHd1XS6kEiu1hDrWzFcBD5M6aG';

// RPC URLs
const RPC_URLS = {
  devnet: process.env.SOLANA_RPC_URL || clusterApiUrl('devnet'),
  'mainnet-beta': process.env.SOLANA_RPC_URL || clusterApiUrl('mainnet-beta')
};

function parseArgs() {
  const args = {
    network: DEFAULT_NETWORK,
    programId: DEFAULT_PROGRAM_ID,
    registryAddress: null,
    rpcUrl: ''
  };

  for (let i = 0; i < process.argv.length; i++) {
    if (process.argv[i] === '--network' && process.argv[i + 1]) {
      args.network = process.argv[i + 1];
    } else if (process.argv[i] === '--program-id' && process.argv[i + 1]) {
      args.programId = process.argv[i + 1];
    } else if (process.argv[i] === '--registry' && process.argv[i + 1]) {
      args.registryAddress = process.argv[i + 1];
    } else if (process.argv[i] === '--rpc-url' && process.argv[i + 1]) {
      args.rpcUrl = process.argv[i + 1];
    }
  }

  if (!args.rpcUrl) {
    args.rpcUrl = RPC_URLS[args.network] || RPC_URLS['mainnet-beta'];
  }

  return args;
}

async function checkRegistry() {
  console.log('\n🔍 Checking Registry Account Status...\n');

  const args = parseArgs();

  console.log('📋 Configuration:');
  console.log(`   Network:      ${args.network}`);
  console.log(`   Program ID:   ${args.programId}`);
  console.log(`   RPC URL:      ${args.rpcUrl}\n`);

  try {
    const programId = new PublicKey(args.programId);
    const connection = new Connection(args.rpcUrl, 'confirmed');

    // Derive registry PDA
    console.log('🔑 Deriving registry PDA...');
    const [registryPda, bump] = PublicKey.findProgramAddressSync(
      [Buffer.from('registry')],
      programId
    );
    console.log(`   Registry PDA: ${registryPda.toString()}`);
    console.log(`   Bump: ${bump}\n`);

    // Use provided address or derived PDA
    const registryAddress = args.registryAddress 
      ? new PublicKey(args.registryAddress)
      : registryPda;

    if (args.registryAddress) {
      console.log(`   Using provided address: ${registryAddress.toString()}`);
      console.log(`   Derived PDA: ${registryPda.toString()}`);
      if (!registryAddress.equals(registryPda)) {
        console.log('   ⚠️  WARNING: Provided address does not match derived PDA!\n');
      } else {
        console.log('   ✅ Address matches derived PDA\n');
      }
    }

    // Check if account exists
    console.log('📡 Checking account existence...');
    const accountInfo = await connection.getAccountInfo(registryAddress);
    
    if (!accountInfo) {
      console.log('❌ Account does not exist!\n');
      console.log('💡 Solution: Initialize the contract using:');
      console.log(`   node scripts/initialize.js --program-id ${args.programId}\n`);
      return;
    }

    console.log('✅ Account exists');
    console.log(`   Owner: ${accountInfo.owner.toString()}`);
    console.log(`   Lamports: ${accountInfo.lamports}`);
    console.log(`   Data Length: ${accountInfo.data.length} bytes`);
    console.log(`   Executable: ${accountInfo.executable}\n`);

    // Check if owner is the program
    if (!accountInfo.owner.equals(programId)) {
      console.log('❌ Account owner does not match program ID!');
      console.log(`   Expected: ${programId.toString()}`);
      console.log(`   Got: ${accountInfo.owner.toString()}\n`);
      return;
    }

    console.log('✅ Account owner matches program ID\n');

    // Try to load IDL and deserialize
    console.log('📦 Loading IDL...');
    const idlPath = path.join(process.cwd(), 'target/idl/wallet_registry.json');
    
    if (!fs.existsSync(idlPath)) {
      console.log('❌ IDL not found!');
      console.log(`   Path: ${idlPath}`);
      console.log('💡 Solution: Run "anchor build" to generate the IDL\n');
      return;
    }

    const idlJson = JSON.parse(fs.readFileSync(idlPath, 'utf-8'));
    const idl = idlJson;

    // Create a dummy provider (we don't need a real wallet for reading)
    const dummyKeypair = anchor.web3.Keypair.generate();
    const wallet = new anchor.Wallet(dummyKeypair);
    const provider = new anchor.AnchorProvider(
      connection,
      wallet,
      { commitment: 'confirmed' }
    );
    anchor.setProvider(provider);

    // Ensure IDL has programId
    if (!idl.metadata) {
      idl.metadata = {};
    }
    idl.metadata.address = programId.toString();

    // Create program instance
    console.log('   Creating program instance...');
    const program = new anchor.Program(idl, programId, provider);
    console.log('✅ Program instance created\n');

    // Try to fetch the registry account
    console.log('🔍 Attempting to deserialize registry account...');
    try {
      const registryAccount = await program.account.Registry.fetch(registryAddress);
      
      console.log('✅ Account successfully deserialized!\n');
      console.log('📊 Registry Details:');
      console.log(`   USDT Mint: ${new PublicKey(registryAccount.usdtMint).toString()}`);
      console.log(`   Owner: ${new PublicKey(registryAccount.owner).toString()}`);
      console.log(`   Total Registrations: ${registryAccount.totalRegistrations.toString()}`);
      console.log(`   Registrations Count: ${registryAccount.registrations.length}\n`);

      if (registryAccount.registrations.length > 0) {
        console.log('📋 Recent Registrations:');
        registryAccount.registrations.slice(0, 5).forEach((reg, idx) => {
          console.log(`   ${idx + 1}. Wallet: ${new PublicKey(reg.wallet).toString()}`);
          console.log(`      Registered: ${new Date(reg.registeredAt.toNumber() * 1000).toISOString()}`);
          console.log(`      Verified: ${reg.isVerified}\n`);
        });
        if (registryAccount.registrations.length > 5) {
          console.log(`   ... and ${registryAccount.registrations.length - 5} more\n`);
        }
      }

    } catch (deserializeError) {
      console.log('❌ Failed to deserialize account!\n');
      console.log('   Error:', deserializeError.message);
      
      // Check if account is empty or has wrong data
      if (accountInfo.data.length < 8) {
        console.log('\n💡 Account appears to be empty or uninitialized.');
        console.log('   The account exists but has not been initialized yet.\n');
        console.log('   Solution: Initialize the contract using:');
        console.log(`   node scripts/initialize.js --program-id ${args.programId}\n`);
      } else {
        console.log('\n💡 Possible causes:');
        console.log('   1. Account was initialized with a different version of the contract');
        console.log('   2. IDL version mismatch (contract was updated but IDL is old)');
        console.log('   3. Account structure changed (e.g., added/removed fields)');
        console.log('   4. Account data is corrupted\n');
        console.log('   Solutions:');
        console.log('   1. Ensure IDL matches the deployed contract version');
        console.log('   2. Rebuild and redeploy: anchor build && anchor deploy');
        console.log('   3. If account is uninitialized, run initialize script');
        console.log('   4. Check that the frontend is using the correct IDL\n');
      }

      // Show raw account data (first 100 bytes)
      console.log('📄 Raw Account Data (first 100 bytes):');
      const dataPreview = accountInfo.data.slice(0, 100);
      console.log('   Hex:', Buffer.from(dataPreview).toString('hex'));
      console.log('   Base64:', Buffer.from(dataPreview).toString('base64'));
      console.log('   Length:', accountInfo.data.length, 'bytes\n');
    }

    console.log('📋 Account Info:');
    console.log(`   Address: https://explorer.solana.com/address/${registryAddress.toString()}?cluster=${args.network}`);
    console.log(`   Program: https://explorer.solana.com/address/${programId.toString()}?cluster=${args.network}\n`);

  } catch (error) {
    console.error('\n❌ Error:', error.message);
    if (error.stack) {
      console.error('\nStack:', error.stack);
    }
    throw error;
  }
}

// Run check
checkRegistry()
  .then(() => {
    console.log('✅ Check completed\n');
    process.exit(0);
  })
  .catch((error) => {
    console.error('\n❌ Fatal error:', error.message);
    process.exit(1);
  });
