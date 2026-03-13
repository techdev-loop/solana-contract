#!/usr/bin/env node

/**
 * Deploy Solana WalletRegistry contract using Node.js and @solana/web3.js
 * 
 * Prerequisites:
 *   - Anchor build completed: anchor build
 *   - Node.js dependencies installed: npm install @solana/web3.js @solana/spl-token bs58
 *   - Wallet keypair file exists: target/deploy/wallet_registry-keypair.json
 * 
 * Usage:
 *   node scripts/deploy-nodejs.js devnet
 *   node scripts/deploy-nodejs.js mainnet-beta
 */

const fs = require('fs');
const path = require('path');
const { Connection, Keypair, PublicKey, sendAndConfirmTransaction, Transaction } = require('@solana/web3.js');
const bs58 = require('bs58');

// Get network from command line
const network = process.argv[2] || 'devnet';

// Network RPC URLs
const RPC_URLS = {
  devnet: 'https://api.devnet.solana.com',
  'mainnet-beta': 'https://api.mainnet.solana.com',
  localnet: 'http://127.0.0.1:8899'
};

const rpcUrl = RPC_URLS[network] || RPC_URLS.devnet;

async function deployContract() {
  console.log(`\n🚀 Deploying WalletRegistry to Solana ${network}...\n`);

  // Connect to cluster
  console.log(`📡 Connecting to ${network}...`);
  const connection = new Connection(rpcUrl, 'confirmed');
  
  // Get program keypair
  const programKeypairPath = path.join(__dirname, '../target/deploy/wallet_registry-keypair.json');
  if (!fs.existsSync(programKeypairPath)) {
    throw new Error(`Program keypair not found at ${programKeypairPath}. Please run 'anchor build' first.`);
  }
  
  const programKeypair = Keypair.fromSecretKey(
    Uint8Array.from(JSON.parse(fs.readFileSync(programKeypairPath, 'utf-8')))
  );
  const programId = programKeypair.publicKey;
  console.log(`📋 Program ID: ${programId.toString()}`);

  // Get deployer wallet (from Solana config or environment)
  const deployerKeypairPath = process.env.SOLANA_KEYPAIR || 
    path.join(process.env.HOME || process.env.USERPROFILE, '.config/solana/id.json');
  
  if (!fs.existsSync(deployerKeypairPath)) {
    throw new Error(`Deployer keypair not found. Please set SOLANA_KEYPAIR or configure Solana CLI wallet.`);
  }
  
  const deployerKeypair = Keypair.fromSecretKey(
    Uint8Array.from(JSON.parse(fs.readFileSync(deployerKeypairPath, 'utf-8')))
  );
  console.log(`👤 Deployer: ${deployerKeypair.publicKey.toString()}`);

  // Check balance
  const balance = await connection.getBalance(deployerKeypair.publicKey);
  const balanceSOL = balance / 1e9;
  console.log(`💰 Balance: ${balanceSOL} SOL`);

  if (balanceSOL < 2) {
    if (network === 'devnet') {
      console.log('💸 Requesting airdrop...');
      const signature = await connection.requestAirdrop(deployerKeypair.publicKey, 2 * 1e9);
      await connection.confirmTransaction(signature);
      console.log('✅ Airdrop received');
    } else {
      throw new Error('Insufficient balance. Please fund your wallet.');
    }
  }

  // Read program binary
  const programSoPath = path.join(__dirname, '../target/deploy/wallet_registry.so');
  if (!fs.existsSync(programSoPath)) {
    throw new Error(`Program binary not found at ${programSoPath}. Please run 'anchor build' first.`);
  }
  
  console.log('📦 Reading program binary...');
  const programData = fs.readFileSync(programSoPath);
  console.log(`   Size: ${(programData.length / 1024).toFixed(2)} KB`);

  // Deploy program
  console.log('🚀 Deploying program...');
  try {
    const programBuffer = Buffer.from(programData);
    
    // Create buffer account transaction
    const { blockhash, lastValidBlockHeight } = await connection.getLatestBlockhash('finalized');
    
    // Use Solana CLI's program deploy approach
    // Note: This is a simplified version. For production, use anchor deploy or solana program deploy
    console.log('⚠️  Note: For full deployment, use "anchor deploy" or "solana program deploy"');
    console.log('   This script demonstrates the programmatic approach.');
    
    // Get program account info
    const programInfo = await connection.getAccountInfo(programId);
    if (programInfo) {
      console.log(`✅ Program already deployed at ${programId.toString()}`);
      console.log(`   Data length: ${programInfo.data.length} bytes`);
      console.log(`   Owner: ${programInfo.owner.toString()}`);
    } else {
      console.log('ℹ️  Program not yet deployed. Use one of these methods:');
      console.log('   1. anchor deploy --provider.cluster ' + network);
      console.log('   2. solana program deploy target/deploy/wallet_registry.so --program-id target/deploy/wallet_registry-keypair.json');
      console.log('   3. Use Solana Playground (https://beta.solpg.io)');
    }

    console.log('\n=== Deployment Information ===');
    console.log(`Network: ${network}`);
    console.log(`Program ID: ${programId.toString()}`);
    console.log(`RPC URL: ${rpcUrl}`);
    console.log(`\nView on Explorer: https://explorer.solana.com/address/${programId.toString()}?cluster=${network}`);
    
  } catch (error) {
    console.error('❌ Deployment failed:', error.message);
    throw error;
  }
}

// Run deployment
deployContract()
  .then(() => {
    console.log('\n✅ Script completed');
    process.exit(0);
  })
  .catch((error) => {
    console.error('\n❌ Error:', error.message);
    process.exit(1);
  });
