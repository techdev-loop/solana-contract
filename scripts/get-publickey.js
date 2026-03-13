#!/usr/bin/env node

/**
 * Get Program Public Key
 * 
 * This script reads the program keypair and displays the public key
 * 
 * Usage:
 *   node scripts/get-publickey.js
 *   node scripts/get-publickey.js --keypair path/to/keypair.json
 */

const fs = require('fs');
const path = require('path');
const { execSync } = require('child_process');

// Configuration
const DEFAULT_KEYPAIR_PATH = path.join(__dirname, '../target/deploy/wallet_registry-keypair.json');

// Get keypair path from command line or use default
const keypairPath = process.argv.includes('--keypair')
  ? process.argv[process.argv.indexOf('--keypair') + 1]
  : DEFAULT_KEYPAIR_PATH;

console.log('\n🔍 Reading Program Public Key...\n');

try {
  // Check if keypair exists
  if (!fs.existsSync(keypairPath)) {
    throw new Error(`Keypair not found at: ${keypairPath}\n   Run: node scripts/generate-keypair.js`);
  }

  // Check if Solana CLI is installed
  try {
    execSync('solana --version', { stdio: 'ignore' });
  } catch (error) {
    // Fallback: try to extract public key from keypair JSON
    console.log('⚠️  Solana CLI not found. Extracting from keypair file...');
    const keypairData = JSON.parse(fs.readFileSync(keypairPath, 'utf-8'));
    
    // Convert keypair array to base58 (simplified - for display only)
    // Note: This is a simplified version. For production, use Solana CLI or @solana/web3.js
    console.log('   Keypair file found, but public key extraction requires Solana CLI.');
    console.log('   Please install Solana CLI or use: node scripts/get-publickey-web3.js');
    process.exit(1);
  }

  // Get public key using Solana CLI
  const publicKey = execSync(`solana address -k "${keypairPath}"`, { encoding: 'utf-8' }).trim();
  
  // Read keypair file for additional info
  const keypairData = JSON.parse(fs.readFileSync(keypairPath, 'utf-8'));
  const keypairSize = Buffer.from(JSON.stringify(keypairData)).length;

  console.log('✅ Program Public Key:\n');
  console.log(`   📍 Keypair Path: ${keypairPath}`);
  console.log(`   🔑 Public Key:   ${publicKey}`);
  console.log(`   📦 Keypair Size: ${keypairSize} bytes\n`);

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
