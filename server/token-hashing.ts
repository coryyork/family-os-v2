import { createHmac, randomBytes } from "crypto";

/**
 * Get the HMAC secret for inbound email token hashing
 * Falls back to a default secret if not set (for development only)
 */
function getInboundEmailSecret(): string {
  const secret = process.env.INBOUND_EMAIL_SECRET;
  
  if (!secret) {
    // Generate a warning in development but allow fallback
    console.warn("WARNING: INBOUND_EMAIL_SECRET not set. Using default secret for development only.");
    return "default-secret-change-in-production";
  }
  
  return secret;
}

/**
 * Hash an inbound email token using HMAC-SHA256
 * This provides security by storing only the hash in the database
 */
export function hashInboundEmailToken(token: string): string {
  if (!token) {
    throw new Error("Token cannot be empty");
  }
  
  const secret = getInboundEmailSecret();
  return createHmac('sha256', secret)
    .update(token)
    .digest('hex');
}

/**
 * Generate a new random token for inbound email
 * Returns the plaintext token (to be given to user) and its hash (to be stored in DB)
 */
export function generateInboundEmailTokenAndHash(): { token: string; hash: string } {
  // Generate a cryptographically secure random token
  const token = randomBytes(32).toString('hex');
  const hash = hashInboundEmailToken(token);
  
  return { token, hash };
}

/**
 * Verify if a plaintext token matches a stored hash
 */
export function verifyInboundEmailToken(plainToken: string, storedHash: string): boolean {
  if (!plainToken || !storedHash) {
    return false;
  }
  
  try {
    const computedHash = hashInboundEmailToken(plainToken);
    return computedHash === storedHash;
  } catch (error) {
    console.error("Error verifying inbound email token:", error);
    return false;
  }
}