#!/usr/bin/env node

/**
 * Get Registry PDA Address
 * 
 * This script shows the correct registry PDA address for a given program ID.
 * 
 * Usage:
 *   node scripts/get-registry-pda.js --program-id <PROGRAM_ID>
 */

const { PublicKey } = require('@solana/web3.js');

function getRegistryPDA(programIdString) {
  try {
    const programId = new PublicKey(programIdString);
    
    // Derive the registry PDA
    const [registryPda, bump] = PublicKey.findProgramAddressSync(
      [Buffer.from('registry')],
      programId
    );
    
    console.log('\n📋 Registry PDA Information:\n');
    console.log(`Program ID: ${programId.toString()}`);
    console.log(`Registry PDA: ${registryPda.toString()}`);
    console.log(`Bump: ${bump}\n`);
    console.log('💡 This is the correct registry address for your program.');
    console.log('   Use this address when initializing the registry.\n');
    
    return registryPda.toString();
  } catch (error) {
    console.error('❌ Error:', error.message);
    if (error.message.includes('Invalid public key')) {
      console.error('\n💡 Make sure you provide a valid Solana public key.\n');
    }
    throw error;
  }
}

// Parse command line arguments
const programId = process.argv.find(arg => arg.startsWith('--program-id='))?.split('=')[1] 
  || process.argv[process.argv.indexOf('--program-id') + 1]
  || process.env.SOLANA_CONTRACT_ADDRESS;

if (!programId) {
  console.error('Usage: node get-registry-pda.js --program-id <PROGRAM_ID>');
  console.error('   Or set SOLANA_CONTRACT_ADDRESS environment variable');
  process.exit(1);
}

getRegistryPDA(programId);
