import crypto from 'crypto';

/**
 * Secure token encryption service for protecting OAuth tokens in the database
 * Uses AES-256-GCM encryption with random IVs for maximum security
 */
export class TokenEncryption {
  private static readonly ALGORITHM = 'aes-256-gcm';
  private static readonly IV_LENGTH = 12; // 96 bits for GCM
  private static readonly TAG_LENGTH = 16; // 128 bits for GCM
  private static readonly KEY_LENGTH = 32; // 256 bits

  /**
   * Get or generate encryption key from environment or create a secure default
   */
  private static getEncryptionKey(): Buffer {
    // Try to get encryption key from environment
    const envKey = process.env.OAUTH_TOKEN_ENCRYPTION_KEY;
    
    if (envKey) {
      // If provided, use it (should be base64 encoded 32-byte key)
      try {
        const key = Buffer.from(envKey, 'base64');
        if (key.length === this.KEY_LENGTH) {
          return key;
        }
        console.warn('OAUTH_TOKEN_ENCRYPTION_KEY has invalid length, generating new key');
      } catch (error) {
        console.warn('Invalid OAUTH_TOKEN_ENCRYPTION_KEY format, generating new key');
      }
    }

    // Generate a key from existing environment secrets for consistency
    const seed = process.env.DATABASE_URL || process.env.REPL_ID || 'default-seed';
    const hash = crypto.createHash('sha256').update(seed + 'oauth-token-encryption').digest();
    
    // Log warning that a derived key is being used
    if (!envKey) {
      console.warn('OAUTH_TOKEN_ENCRYPTION_KEY not set, using derived key. For production, set a secure random key.');
    }
    
    return hash;
  }

  /**
   * Encrypt a token string using AES-256-GCM
   * @param token The plaintext token to encrypt
   * @returns Base64 encoded string containing IV + encrypted data + auth tag
   */
  static encrypt(token: string): string {
    if (!token) {
      throw new Error('Token cannot be empty');
    }

    try {
      const key = this.getEncryptionKey();
      const iv = crypto.randomBytes(this.IV_LENGTH);
      
      // Create GCM cipher with key and IV
      const cipher = crypto.createCipheriv(this.ALGORITHM, key, iv);
      
      // Encrypt the token
      let encrypted = cipher.update(token, 'utf8');
      encrypted = Buffer.concat([encrypted, cipher.final()]);
      
      // Get the authentication tag
      const authTag = cipher.getAuthTag();
      
      // Combine IV + encrypted data + auth tag
      const combined = Buffer.concat([iv, encrypted, authTag]);
      return combined.toString('base64');
    } catch (error) {
      console.error('Token encryption failed:', error);
      throw new Error('Failed to encrypt token');
    }
  }

  /**
   * Decrypt a token string using AES-256-GCM
   * @param encryptedToken Base64 encoded string containing IV + encrypted data + auth tag
   * @returns The decrypted plaintext token
   */
  static decrypt(encryptedToken: string): string {
    if (!encryptedToken) {
      throw new Error('Encrypted token cannot be empty');
    }

    try {
      const key = this.getEncryptionKey();
      const combined = Buffer.from(encryptedToken, 'base64');
      
      // Ensure we have minimum required length
      const minLength = this.IV_LENGTH + this.TAG_LENGTH;
      if (combined.length < minLength) {
        throw new Error('Invalid encrypted token format - too short');
      }
      
      // Extract components
      const iv = combined.subarray(0, this.IV_LENGTH);
      const authTag = combined.subarray(-this.TAG_LENGTH);
      const encrypted = combined.subarray(this.IV_LENGTH, -this.TAG_LENGTH);
      
      // Create GCM decipher with key and IV
      const decipher = crypto.createDecipheriv(this.ALGORITHM, key, iv);
      decipher.setAuthTag(authTag);
      
      // Decrypt the data
      let decrypted = decipher.update(encrypted);
      decrypted = Buffer.concat([decrypted, decipher.final()]);
      
      return decrypted.toString('utf8');
    } catch (error) {
      console.error('Token decryption failed:', error);
      
      // If this fails, the token might be from the old broken implementation
      // We'll try to handle migration gracefully
      if ((error as Error).message?.includes('bad decrypt') || (error as Error).message?.includes('Unsupported state')) {
        console.warn('Token appears to be from legacy encryption format - unable to decrypt');
        throw new Error('Token was encrypted with incompatible format and cannot be recovered');
      }
      
      throw new Error('Failed to decrypt token - token may be corrupted or key changed');
    }
  }

  /**
   * Validate that a token can be successfully encrypted and decrypted
   * @param token The token to test
   * @returns True if encryption/decryption works correctly
   */
  static validateEncryption(token: string): boolean {
    try {
      const encrypted = this.encrypt(token);
      const decrypted = this.decrypt(encrypted);
      return decrypted === token;
    } catch (error) {
      console.error('Encryption validation failed:', error);
      return false;
    }
  }

  /**
   * Generate a secure encryption key for environment variable
   * @returns Base64 encoded 32-byte key
   */
  static generateEncryptionKey(): string {
    return crypto.randomBytes(this.KEY_LENGTH).toString('base64');
  }

  /**
   * Migrate tokens from broken legacy format to current format
   * This is a recovery method for tokens that may have been corrupted
   * by the previous implementation
   */
  static attemptTokenMigration(corruptedToken: string): string | null {
    // For now, we can't recover tokens from the broken implementation
    // The user will need to re-authenticate their Google Calendar connection
    console.warn('Cannot migrate corrupted token - user will need to re-authenticate');
    return null;
  }
}

// Export convenience functions
export const encryptToken = (token: string): string => TokenEncryption.encrypt(token);
export const decryptToken = (encryptedToken: string): string => TokenEncryption.decrypt(encryptedToken);
export const validateTokenEncryption = TokenEncryption.validateEncryption;
export const generateEncryptionKey = TokenEncryption.generateEncryptionKey;
export const attemptTokenMigration = TokenEncryption.attemptTokenMigration;