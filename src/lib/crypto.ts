import { createCipheriv, createDecipheriv, randomBytes, createHash } from 'node:crypto';

const ALGORITHM = 'aes-256-gcm';
const IV_LENGTH = 12; // 96 bits for GCM

function getKey(): Buffer {
  const keyStr = process.env.CORTEX_SECRET_KEY;
  if (!keyStr || keyStr.length < 32) {
    throw new Error('CORTEX_SECRET_KEY must be set in environment and at least 32 characters long');
  }
  // Hash the env var to ensure it's exactly 32 bytes (256 bits)
  return createHash('sha256').update(keyStr).digest();
}

export function encryptProviderKey(plaintext: string): string {
  const iv = randomBytes(IV_LENGTH);
  const cipher = createCipheriv(ALGORITHM, getKey(), iv);
  let encrypted = cipher.update(plaintext, 'utf8', 'hex');
  encrypted += cipher.final('hex');
  const authTag = cipher.getAuthTag().toString('hex');
  // Format: iv:authTag:encryptedData
  return `${iv.toString('hex')}:${authTag}:${encrypted}`;
}

export function decryptProviderKey(ciphertext: string): string {
  if (!ciphertext || !ciphertext.includes(':')) {
    return ciphertext; // Assume it's a placeholder or already plaintext (e.g., "ollama")
  }
  const [ivHex, authTagHex, encryptedHex] = ciphertext.split(':');
  if (!ivHex || !authTagHex || !encryptedHex) {
    throw new Error('Invalid encrypted key format');
  }
  const decipher = createDecipheriv(ALGORITHM, getKey(), Buffer.from(ivHex, 'hex'));
  decipher.setAuthTag(Buffer.from(authTagHex, 'hex'));
  let decrypted = decipher.update(encryptedHex, 'hex', 'utf8');
  decrypted += decipher.final('utf8');
  return decrypted;
}
