#!/usr/bin/env node

/**
 * Verify Registry PDA Address
 * 
 * This script verifies if a given registry address is the correct PDA
 * for a program ID.
 */

const { PublicKey } = require('@solana/web3.js');

function verifyRegistryPDA(programIdString, registryAddressString) {
  console.log('\n🔍 Verifying Registry PDA...\n');
  
  try {
    const programId = new PublicKey(programIdString);
    const registryAddress = new PublicKey(registryAddressString);
    
    console.log(`Program ID: ${programId.toString()}`);
    console.log(`Registry Address: ${registryAddress.toString()}\n`);
    
    // Derive the registry PDA
    const [derivedPDA, bump] = PublicKey.findProgramAddressSync(
      [Buffer.from('registry')],
      programId
    );
    
    console.log(`Derived PDA: ${derivedPDA.toString()}`);
    console.log(`Bump: ${bump}\n`);
    
    if (derivedPDA.equals(registryAddress)) {
      console.log('✅ SUCCESS: The registry address matches the derived PDA!');
      console.log('   This is the correct registry address for your program.\n');
      return true;
    } else {
      console.log('❌ MISMATCH: The registry address does NOT match the derived PDA!');
      console.log(`   Expected: ${derivedPDA.toString()}`);
      console.log(`   Got: ${registryAddress.toString()}\n`);
      console.log('💡 Note: Registry addresses are PDAs (Program Derived Addresses)');
      console.log('   They are deterministically derived from the program ID and seeds.');
      console.log('   You cannot use an arbitrary address - it must be the derived PDA.\n');
      return false;
    }
    
  } catch (error) {
    console.error('❌ Error:', error.message);
    return false;
  }
}

// Parse command line arguments
const programId = process.argv.find(arg => arg.startsWith('--program-id='))?.split('=')[1] 
  || process.argv[process.argv.indexOf('--program-id') + 1];

const registryAddress = process.argv.find(arg => arg.startsWith('--registry='))?.split('=')[1]
  || process.argv[process.argv.indexOf('--registry') + 1];

if (!programId || !registryAddress) {
  console.error('Usage: node verify-registry-pda.js --program-id <PROGRAM_ID> --registry <REGISTRY_ADDRESS>');
  process.exit(1);
}

const isValid = verifyRegistryPDA(programId, registryAddress);
process.exit(isValid ? 0 : 1);
