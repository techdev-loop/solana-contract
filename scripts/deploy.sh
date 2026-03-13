#!/bin/bash

# Deploy Solana WalletRegistry contract
# 
# Prerequisites:
#   - Anchor installed: cargo install --git https://github.com/coral-xyz/anchor avm --locked --force
#   - Solana CLI installed
#   - Wallet configured: solana config set --url <network>
# 
# Usage:
#   ./scripts/deploy.sh devnet
#   ./scripts/deploy.sh mainnet-beta

set -e

NETWORK=${1:-devnet}

echo "Deploying WalletRegistry to Solana $NETWORK..."

# Build the program
echo "Building program..."
anchor build

# Get program ID
PROGRAM_ID=$(solana address -k target/deploy/wallet_registry-keypair.json)
echo "Program ID: $PROGRAM_ID"

# Deploy to network
echo "Deploying to $NETWORK..."
anchor deploy --provider.cluster $NETWORK

echo ""
echo "=== Deployment Successful ==="
echo "Network: $NETWORK"
echo "Program ID: $PROGRAM_ID"
echo ""
echo "Save these values to your backend .env file:"
echo "SOLANA_CONTRACT_ADDRESS=$PROGRAM_ID"
echo "SOLANA_RPC_URL=https://api.$NETWORK.solana.com"
echo "SOLANA_NETWORK=$NETWORK"
echo ""
echo "View on Solana Explorer: https://explorer.solana.com/address/$PROGRAM_ID?cluster=$NETWORK"
