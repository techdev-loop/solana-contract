#!/bin/bash

# Deploy Solana WalletRegistry contract using Solana CLI directly
# 
# Prerequisites:
#   - Solana CLI installed
#   - Anchor build completed: anchor build
#   - Wallet configured: solana config set --url <network>
# 
# Usage:
#   ./scripts/deploy-solana-cli.sh devnet
#   ./scripts/deploy-solana-cli.sh mainnet-beta

set -e

NETWORK=${1:-devnet}

echo "Deploying WalletRegistry to Solana $NETWORK using Solana CLI..."

# Check if build exists
if [ ! -f "target/deploy/wallet_registry.so" ]; then
    echo "Error: Contract not built. Please run 'anchor build' first."
    exit 1
fi

# Set network
solana config set --url $NETWORK

# Check wallet balance
BALANCE=$(solana balance | grep -o '[0-9.]*')
echo "Current balance: $BALANCE SOL"

# Check if sufficient balance (need at least 2 SOL for devnet)
if (( $(echo "$BALANCE < 2" | bc -l) )); then
    echo "Insufficient balance. Requesting airdrop..."
    if [ "$NETWORK" = "devnet" ]; then
        solana airdrop 2
    else
        echo "Error: Insufficient balance for mainnet. Please fund your wallet."
        exit 1
    fi
fi

# Get program ID
PROGRAM_ID=$(solana address -k target/deploy/wallet_registry-keypair.json)
echo "Program ID: $PROGRAM_ID"

# Deploy using Solana CLI
echo "Deploying program..."
solana program deploy \
    --program-id target/deploy/wallet_registry-keypair.json \
    target/deploy/wallet_registry.so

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
