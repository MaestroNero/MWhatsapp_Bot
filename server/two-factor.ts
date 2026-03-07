/**
 * Two-Factor Authentication (2FA) using TOTP
 * Simple implementation without external dependencies
 */

import crypto from "crypto";

// HMAC-based OTP configuration
const TOTP_DIGITS = 6;
const TOTP_PERIOD = 30; // seconds
const TOTP_WINDOW = 1; // Allow 1 period before/after

/**
 * Generate a random base32 secret
 */
export function generateSecret(): string {
  const buffer = crypto.randomBytes(20);
  const base32chars = "ABCDEFGHIJKLMNOPQRSTUVWXYZ234567";
  let secret = "";
  
  for (let i = 0; i < buffer.length; i++) {
    const index = buffer[i] % 32;
    secret += base32chars[index];
  }
  
  return secret;
}

/**
 * Decode base32 to buffer
 */
function base32ToBuffer(base32: string): Buffer {
  const base32chars = "ABCDEFGHIJKLMNOPQRSTUVWXYZ234567";
  const cleanedInput = base32.toUpperCase().replace(/[^A-Z2-7]/g, "");
  
  let bits = "";
  for (const char of cleanedInput) {
    const val = base32chars.indexOf(char);
    bits += val.toString(2).padStart(5, "0");
  }
  
  const bytes: number[] = [];
  for (let i = 0; i + 8 <= bits.length; i += 8) {
    bytes.push(parseInt(bits.substring(i, i + 8), 2));
  }
  
  return Buffer.from(bytes);
}

/**
 * Generate HMAC-based OTP
 */
function generateHOTP(secret: string, counter: number): string {
  const key = base32ToBuffer(secret);
  
  // Convert counter to 8-byte buffer
  const counterBuffer = Buffer.alloc(8);
  counterBuffer.writeBigUInt64BE(BigInt(counter), 0);
  
  // Calculate HMAC-SHA1
  const hmac = crypto.createHmac("sha1", key);
  hmac.update(counterBuffer);
  const hash = hmac.digest();
  
  // Dynamic truncation
  const offset = hash[hash.length - 1] & 0x0f;
  const code =
    ((hash[offset] & 0x7f) << 24) |
    ((hash[offset + 1] & 0xff) << 16) |
    ((hash[offset + 2] & 0xff) << 8) |
    (hash[offset + 3] & 0xff);
  
  // Get the specified number of digits
  const otp = (code % Math.pow(10, TOTP_DIGITS)).toString().padStart(TOTP_DIGITS, "0");
  
  return otp;
}

/**
 * Generate current TOTP token
 */
export function generateTOTP(secret: string): string {
  const counter = Math.floor(Date.now() / 1000 / TOTP_PERIOD);
  return generateHOTP(secret, counter);
}

/**
 * Verify a TOTP token (with time window)
 */
export function verifyTOTP(secret: string, token: string): boolean {
  const now = Math.floor(Date.now() / 1000 / TOTP_PERIOD);
  
  // Check current and adjacent time windows
  for (let i = -TOTP_WINDOW; i <= TOTP_WINDOW; i++) {
    const expectedToken = generateHOTP(secret, now + i);
    if (token === expectedToken) {
      return true;
    }
  }
  
  return false;
}

/**
 * Generate QR code URL for authenticator apps
 */
export function generateQRCodeURL(secret: string, username: string, issuer: string = "NexusFlow"): string {
  const encodedIssuer = encodeURIComponent(issuer);
  const encodedUsername = encodeURIComponent(username);
  const uri = `otpauth://totp/${encodedIssuer}:${encodedUsername}?secret=${secret}&issuer=${encodedIssuer}&algorithm=SHA1&digits=${TOTP_DIGITS}&period=${TOTP_PERIOD}`;
  
  // Return a URL that generates QR code image
  return `https://api.qrserver.com/v1/create-qr-code/?size=200x200&data=${encodeURIComponent(uri)}`;
}

/**
 * Generate backup codes
 */
export function generateBackupCodes(count: number = 10): string[] {
  const codes: string[] = [];
  
  for (let i = 0; i < count; i++) {
    const code = crypto.randomBytes(4).toString("hex").toUpperCase();
    codes.push(`${code.slice(0, 4)}-${code.slice(4)}`);
  }
  
  return codes;
}

/**
 * Hash backup codes for storage
 */
export function hashBackupCode(code: string): string {
  return crypto.createHash("sha256").update(code.replace("-", "").toUpperCase()).digest("hex");
}

/**
 * Verify a backup code
 */
export function verifyBackupCode(code: string, hashedCodes: string[]): { valid: boolean; usedIndex: number } {
  const hashedInput = hashBackupCode(code);
  const index = hashedCodes.indexOf(hashedInput);
  
  return {
    valid: index !== -1,
    usedIndex: index,
  };
}

export interface TwoFactorSetup {
  secret: string;
  qrCodeUrl: string;
  backupCodes: string[];
  hashedBackupCodes: string[];
}

/**
 * Create a new 2FA setup for a user
 */
export function createTwoFactorSetup(username: string): TwoFactorSetup {
  const secret = generateSecret();
  const qrCodeUrl = generateQRCodeURL(secret, username);
  const backupCodes = generateBackupCodes();
  const hashedBackupCodes = backupCodes.map(hashBackupCode);
  
  return {
    secret,
    qrCodeUrl,
    backupCodes,
    hashedBackupCodes,
  };
}
