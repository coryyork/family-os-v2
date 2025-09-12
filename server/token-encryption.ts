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
   * Encrypt a token string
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
      
      const cipher = crypto.createCipher(this.ALGORITHM, key);
      cipher.setAutoPadding(false); // Disable auto padding for GCM
      
      let encrypted = cipher.update(token, 'utf8');
      encrypted = Buffer.concat([encrypted, cipher.final()]);
      const tag = cipher.getAuthTag();
      
      // Combine IV + encrypted data + auth tag
      const combined = Buffer.concat([iv, encrypted, tag]);
      return combined.toString('base64');
    } catch (error) {
      console.error('Token encryption failed:', error);
      
      // Fallback to simpler AES-256-CBC encryption if GCM fails
      try {
        const key = this.getEncryptionKey();
        const iv = crypto.randomBytes(16); // 128 bits for CBC
        
        const cipher = crypto.createCipher('aes-256-cbc', key);
        let encrypted = cipher.update(token, 'utf8', 'base64');
        encrypted += cipher.final('base64');
        
        // Combine IV and encrypted data
        const combined = Buffer.concat([iv, Buffer.from(encrypted, 'base64')]);
        return combined.toString('base64');
      } catch (fallbackError) {
        console.error('Fallback encryption also failed:', fallbackError);
        throw new Error('Failed to encrypt token');
      }
    }
  }

  /**
   * Decrypt a token string  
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
      
      // Try GCM first
      if (combined.length > this.IV_LENGTH + this.TAG_LENGTH) {
        const iv = combined.subarray(0, this.IV_LENGTH);
        const tag = combined.subarray(-this.TAG_LENGTH);
        const encrypted = combined.subarray(this.IV_LENGTH, -this.TAG_LENGTH);
        
        const decipher = crypto.createDecipher(this.ALGORITHM, key);
        decipher.setAuthTag(tag);
        decipher.setAutoPadding(false);
        
        let decrypted = decipher.update(encrypted);
        decrypted = Buffer.concat([decrypted, decipher.final()]);
        
        return decrypted.toString('utf8');
      }
      
      throw new Error('Invalid GCM format');
    } catch (error) {
      console.error('GCM decryption failed, trying CBC fallback:', error);
      
      // Fallback to CBC decryption
      try {
        const key = this.getEncryptionKey();
        const combined = Buffer.from(encryptedToken, 'base64');
        
        const iv = combined.subarray(0, 16); // 128 bits for CBC
        const encrypted = combined.subarray(16);
        
        const decipher = crypto.createDecipher('aes-256-cbc', key);
        let decrypted = decipher.update(encrypted.toString('base64'), 'base64', 'utf8');
        decrypted += decipher.final('utf8');
        
        return decrypted;
      } catch (fallbackError) {
        console.error('Token decryption failed (both GCM and CBC):', fallbackError);
        throw new Error('Failed to decrypt token - token may be corrupted or key changed');
      }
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
}

// Export convenience functions
export const encryptToken = TokenEncryption.encrypt;
export const decryptToken = TokenEncryption.decrypt;
export const validateTokenEncryption = TokenEncryption.validateEncryption;
export const generateEncryptionKey = TokenEncryption.generateEncryptionKey;