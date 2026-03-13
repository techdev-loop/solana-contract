#!/usr/bin/env node

const fs = require("fs");
const path = require("path");
const dotenv = require("dotenv");
const { Keypair } = require("@solana/web3.js");

dotenv.config();

function getArgValue(flag) {
  const index = process.argv.indexOf(flag);
  if (index !== -1 && process.argv[index + 1]) {
    return process.argv[index + 1];
  }
  const prefix = `${flag}=`;
  const withEquals = process.argv.find((arg) => arg.startsWith(prefix));
  if (withEquals) {
    return withEquals.slice(prefix.length);
  }
  return undefined;
}

function parseAsNumberArray(value) {
  const parsed = JSON.parse(value);
  if (!Array.isArray(parsed)) {
    return null;
  }
  if (!parsed.every((n) => Number.isInteger(n) && n >= 0 && n <= 255)) {
    return null;
  }
  return Uint8Array.from(parsed);
}

function parseAsCommaSeparated(value) {
  if (!/^\d+(,\d+)*$/.test(value)) {
    return null;
  }
  const numbers = value.split(",").map((n) => Number(n.trim()));
  if (!numbers.every((n) => Number.isInteger(n) && n >= 0 && n <= 255)) {
    return null;
  }
  return Uint8Array.from(numbers);
}

function parseAsHex(value) {
  const normalized = value.startsWith("0x") ? value.slice(2) : value;
  if (!/^[0-9a-fA-F]+$/.test(normalized) || normalized.length % 2 !== 0) {
    return null;
  }
  return Uint8Array.from(Buffer.from(normalized, "hex"));
}

function parseAsBase64(value) {
  try {
    const bytes = Buffer.from(value, "base64");
    if (!bytes.length) {
      return null;
    }
    return Uint8Array.from(bytes);
  } catch {
    return null;
  }
}

function parseAsBase58(value) {
  try {
    const bs58 = require("bs58");
    return Uint8Array.from(bs58.decode(value));
  } catch {
    return null;
  }
}

function parsePrivateKey(raw) {
  const value = String(raw || "").trim();
  if (!value) {
    throw new Error("SOLANA_PRIVATE_KEY is empty.");
  }

  const candidates = [];

  if (value.startsWith("[") && value.endsWith("]")) {
    const bytes = parseAsNumberArray(value);
    if (bytes) candidates.push(bytes);
  }

  const commaBytes = parseAsCommaSeparated(value);
  if (commaBytes) candidates.push(commaBytes);

  const hexBytes = parseAsHex(value);
  if (hexBytes) candidates.push(hexBytes);

  const b64Bytes = parseAsBase64(value);
  if (b64Bytes) candidates.push(b64Bytes);

  const b58Bytes = parseAsBase58(value);
  if (b58Bytes) candidates.push(b58Bytes);

  for (const bytes of candidates) {
    if (bytes.length === 64) {
      return Keypair.fromSecretKey(bytes);
    }
    if (bytes.length === 32) {
      return Keypair.fromSeed(bytes);
    }
  }

  throw new Error(
    "Unsupported private key format. Use one of: JSON array, comma-separated bytes, hex, base64, or base58."
  );
}

function main() {
  const privateKey = process.env.SOLANA_PRIVATE_KEY;
  const outPath =
    getArgValue("--out") || path.join(process.cwd(), "solana-keypair.json");

  const keypair = parsePrivateKey(privateKey);
  const secretArray = Array.from(keypair.secretKey);

  fs.writeFileSync(outPath, JSON.stringify(secretArray));

  console.log(`Keypair file written: ${outPath}`);
  console.log(`Public key: ${keypair.publicKey.toBase58()}`);
}

try {
  main();
} catch (error) {
  console.error(`Error: ${error.message}`);
  process.exit(1);
}
