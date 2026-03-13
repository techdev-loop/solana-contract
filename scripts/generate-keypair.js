#!/usr/bin/env node

/**
 * Generate Solana Program Keypair
 * 
 * This script generates a new keypair for the Solana program and updates
 * the program ID in lib.rs and Anchor.toml
 * 
 * Usage:
 *   node scripts/generate-keypair.js
 *   node scripts/generate-keypair.js --output target/deploy/wallet_registry-keypair.json
 */

const fs = require('fs');
const path = require('path');
const { execSync } = require('child_process');

// Configuration
const KEYPAIR_NAME = 'wallet_registry-keypair.json';
const DEFAULT_OUTPUT_DIR = path.join(__dirname, '../target/deploy');
const LIB_RS_PATH = path.join(__dirname, '../programs/wallet-registry/src/lib.rs');
const ANCHOR_TOML_PATH = path.join(__dirname, '../Anchor.toml');

// Get output path from command line or use default
const outputPath = process.argv.includes('--output') 
  ? process.argv[process.argv.indexOf('--output') + 1]
  : path.join(DEFAULT_OUTPUT_DIR, KEYPAIR_NAME);

console.log('\n🔑 Generating Solana Program Keypair...\n');

try {
  // Check if Solana CLI is installed
  try {
    execSync('solana --version', { stdio: 'ignore' });
  } catch (error) {
    throw new Error('Solana CLI not found. Please install it first: https://docs.solana.com/cli/install-solana-cli-tools');
  }

  // Create output directory if it doesn't exist
  const outputDir = path.dirname(outputPath);
  if (!fs.existsSync(outputDir)) {
    console.log(`📁 Creating directory: ${outputDir}`);
    fs.mkdirSync(outputDir, { recursive: true });
  }

  // Check if keypair already exists
  if (fs.existsSync(outputPath)) {
    console.log(`⚠️  Keypair already exists at: ${outputPath}`);
    console.log('   Reading existing keypair...');
  } else {
    console.log(`🔨 Generating new keypair...`);
    // Generate new keypair using Solana CLI
    execSync(`solana-keygen new --outfile "${outputPath}" --no-bip39-passphrase --force`, {
      stdio: 'inherit',
      cwd: path.dirname(outputPath)
    });
  }

  // Read the keypair file
  const keypairData = JSON.parse(fs.readFileSync(outputPath, 'utf-8'));
  
  // Get the public key from the keypair
  const publicKey = execSync(`solana address -k "${outputPath}"`, { encoding: 'utf-8' }).trim();
  
  console.log('\n✅ Keypair Generated Successfully!\n');
  console.log('📋 Program Details:');
  console.log(`   Keypair Path: ${outputPath}`);
  console.log(`   Public Key:   ${publicKey}`);
  console.log(`   Keypair Size: ${keypairData.length} bytes\n`);

  // Update lib.rs with new program ID
  console.log('📝 Updating program ID in lib.rs...');
  let libRsContent = fs.readFileSync(LIB_RS_PATH, 'utf-8');
  
  // Replace the declare_id! macro
  const declareIdRegex = /declare_id!\s*\(\s*"[^"]+"\s*\)/;
  if (declareIdRegex.test(libRsContent)) {
    libRsContent = libRsContent.replace(
      declareIdRegex,
      `declare_id!("${publicKey}")`
    );
    fs.writeFileSync(LIB_RS_PATH, libRsContent, 'utf-8');
    console.log(`   ✅ Updated lib.rs with program ID: ${publicKey}`);
  } else {
    console.log('   ⚠️  Could not find declare_id! macro in lib.rs');
  }

  // Update Anchor.toml with new program ID
  console.log('📝 Updating program ID in Anchor.toml...');
  let anchorTomlContent = fs.readFileSync(ANCHOR_TOML_PATH, 'utf-8');
  
  // Update all program ID entries
  const programIdRegex = /wallet_registry\s*=\s*"[^"]+"/g;
  if (programIdRegex.test(anchorTomlContent)) {
    anchorTomlContent = anchorTomlContent.replace(
      programIdRegex,
      `wallet_registry = "${publicKey}"`
    );
    fs.writeFileSync(ANCHOR_TOML_PATH, anchorTomlContent, 'utf-8');
    console.log(`   ✅ Updated Anchor.toml with program ID: ${publicKey}`);
  } else {
    console.log('   ⚠️  Could not find wallet_registry entries in Anchor.toml');
  }

  console.log('\n🎉 Setup Complete!\n');
  console.log('📌 Next Steps:');
  console.log('   1. Review the updated lib.rs and Anchor.toml files');
  console.log('   2. Run: anchor build');
  console.log('   3. Run: anchor deploy --provider.cluster devnet');
  console.log(`\n💡 Program ID: ${publicKey}\n`);

} catch (error) {
  console.error('\n❌ Error:', error.message);
  console.error('\nTroubleshooting:');
  console.error('   1. Ensure Solana CLI is installed');
  console.error('   2. Check file permissions');
  console.error('   3. Verify paths are correct\n');
  process.exit(1);
}
