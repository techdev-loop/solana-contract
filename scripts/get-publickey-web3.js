#!/usr/bin/env node

/**
 * Get Program Public Key (Using @solana/web3.js)
 * 
 * This script reads the program keypair and displays the public key
 * using @solana/web3.js library (no Solana CLI required)
 * 
 * Prerequisites:
 *   npm install @solana/web3.js
 * 
 * Usage:
 *   node scripts/get-publickey-web3.js
 *   node scripts/get-publickey-web3.js --keypair path/to/keypair.json
 */

const fs = require('fs');
const path = require('path');

// Try to load @solana/web3.js
let PublicKey, Keypair;
try {
  const solanaWeb3 = require('@solana/web3.js');
  PublicKey = solanaWeb3.PublicKey;
  Keypair = solanaWeb3.Keypair;
} catch (error) {
  console.error('\n❌ Error: @solana/web3.js not found');
  console.error('   Install it with: npm install @solana/web3.js\n');
  process.exit(1);
}

// Configuration
const DEFAULT_KEYPAIR_PATH = path.join(__dirname, '../target/deploy/wallet_registry-keypair.json');

// Get keypair path from command line or use default
const keypairPath = process.argv.includes('--keypair')
  ? process.argv[process.argv.indexOf('--keypair') + 1]
  : DEFAULT_KEYPAIR_PATH;

console.log('\n🔍 Reading Program Public Key (Web3.js)...\n');

try {
  // Check if keypair exists
  if (!fs.existsSync(keypairPath)) {
    throw new Error(`Keypair not found at: ${keypairPath}\n   Run: node scripts/generate-keypair.js`);
  }

  // Read keypair file
  const keypairData = JSON.parse(fs.readFileSync(keypairPath, 'utf-8'));
  
  // Create Keypair from file
  const keypair = Keypair.fromSecretKey(Uint8Array.from(keypairData));
  const publicKey = keypair.publicKey.toString();
  
  const keypairSize = Buffer.from(JSON.stringify(keypairData)).length;

  console.log('✅ Program Public Key:\n');
  console.log(`   📍 Keypair Path: ${keypairPath}`);
  console.log(`   🔑 Public Key:   ${publicKey}`);
  console.log(`   📦 Keypair Size: ${keypairSize} bytes\n`);

  // Validate public key
  try {
    new PublicKey(publicKey);
    console.log('✅ Public key is valid\n');
  } catch (error) {
    console.log('⚠️  Warning: Public key validation failed\n');
  }

  // Check if program ID matches in lib.rs
  const libRsPath = path.join(__dirname, '../programs/wallet-registry/src/lib.rs');
  if (fs.existsSync(libRsPath)) {
    const libRsContent = fs.readFileSync(libRsPath, 'utf-8');
    const declareIdMatch = libRsContent.match(/declare_id!\s*\(\s*"([^"]+)"\s*\)/);
    
    if (declareIdMatch) {
      const declaredId = declareIdMatch[1];
      if (declaredId === publicKey) {
        console.log('✅ Program ID matches in lib.rs');
      } else {
        console.log('⚠️  Program ID mismatch!');
        console.log(`   lib.rs:     ${declaredId}`);
        console.log(`   Keypair:    ${publicKey}`);
        console.log('\n   Run: node scripts/generate-keypair.js to update');
      }
    }
  }

  console.log('\n📋 Copy this to your .env file:');
  console.log(`   SOLANA_CONTRACT_ADDRESS=${publicKey}\n`);

} catch (error) {
  console.error('\n❌ Error:', error.message);
  process.exit(1);
}
