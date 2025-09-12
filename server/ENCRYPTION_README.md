# Google Calendar OAuth Token Encryption

## Overview

This implementation adds secure encryption for Google Calendar OAuth tokens stored in the database. Previously, `accessToken` and `refreshToken` were stored in plaintext, creating a critical security vulnerability.

## Security Implementation

### Encryption Service (`server/token-encryption.ts`)
- **Algorithm**: AES-256-GCM with random IVs
- **Key Management**: Environment variable with fallback to derived key
- **Storage Format**: Base64 encoded (IV + encrypted data + auth tag)
- **Error Handling**: Graceful fallback to CBC mode if GCM fails

### Storage Layer Integration (`server/storage.ts`)
The storage layer automatically encrypts/decrypts tokens:

- **createGoogleCalendarConnection()**: Encrypts tokens before database insert
- **getGoogleCalendarConnection()**: Decrypts tokens when retrieving from database  
- **updateGoogleCalendarConnection()**: Encrypts updated tokens
- **Error Recovery**: Marks connection as disconnected if decryption fails

### Google Calendar Service Compatibility
The `GoogleCalendarService` requires no changes - it retrieves decrypted tokens transparently from the storage layer.

## Environment Variable Setup

### Production Configuration (Recommended)
Set a secure 32-byte encryption key:

```bash
# Generate a secure key using Node.js crypto
OAUTH_TOKEN_ENCRYPTION_KEY=$(node -e "console.log(require('crypto').randomBytes(32).toString('base64'))")

# Or use a pre-generated secure key
OAUTH_TOKEN_ENCRYPTION_KEY="your-base64-encoded-32-byte-key-here"
```

### Development/Default Configuration
If `OAUTH_TOKEN_ENCRYPTION_KEY` is not set, the system derives a key from:
1. `DATABASE_URL` environment variable
2. `REPL_ID` environment variable  
3. Default seed as fallback

## Security Features

### Encryption
- **AES-256-GCM**: Provides both encryption and authentication
- **Random IVs**: Each token encrypted with unique initialization vector
- **Additional Authenticated Data (AAD)**: Prevents tampering
- **Fallback Support**: CBC mode if GCM fails

### Error Handling
- **Corrupted Token Recovery**: Automatically marks connections as disconnected
- **Key Rotation Support**: Fails gracefully if encryption key changes
- **Validation Function**: Test encryption/decryption round-trip

### Database Security
- **No Plaintext Storage**: All tokens encrypted before database insert
- **Transparent Operation**: Application code unchanged
- **Backwards Compatibility**: Handles transition period safely

## API Usage

```typescript
import { encryptToken, decryptToken, validateTokenEncryption } from './token-encryption';

// Encrypt a token
const encrypted = encryptToken('ya29.access-token-here');

// Decrypt a token
const decrypted = decryptToken(encrypted);

// Validate encryption works
const isValid = validateTokenEncryption('test-token');
```

## Migration and Deployment

### Existing Installations
1. Deploy the new code with encryption service
2. Set `OAUTH_TOKEN_ENCRYPTION_KEY` environment variable
3. Existing plaintext tokens will be encrypted on next update
4. Users with corrupted tokens will need to reconnect (automatic fallback)

### New Installations
- All tokens encrypted from first connection
- No migration needed

## Security Considerations

### Key Management
- **Production**: Always use `OAUTH_TOKEN_ENCRYPTION_KEY`
- **Key Storage**: Store encryption key separately from database
- **Key Rotation**: Change key requires user reconnection
- **Key Security**: Never log or expose encryption keys

### Monitoring
- Watch logs for decryption failures (indicates attacks or corruption)
- Monitor "connection corrupted" messages
- Track reconnection rates after key changes

## Testing

The implementation includes:
- Round-trip encryption/decryption validation
- Error handling for corrupted data
- Backwards compatibility testing
- Key derivation fallback testing

## Performance Impact

- **Minimal**: Encryption/decryption happens only on token read/write
- **No Runtime Impact**: Google Calendar API calls unchanged
- **Storage Overhead**: ~33% increase in token storage size (base64 encoding)

This implementation ensures Google Calendar OAuth tokens are never stored in plaintext, protecting user credentials even if the database is compromised.