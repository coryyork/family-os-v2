# SendGrid Inbound Email Setup Guide

This guide walks you through configuring SendGrid Inbound Parse to enable email-to-todo functionality in your application.

## Overview

The email-to-todo feature allows users to create todos by sending emails to special addresses. When properly configured, emails sent to `u-{userId}-{token}@yourdomain.com` will automatically create todos in the user's private workspace.

## Prerequisites

- A SendGrid account with API access
- A domain name that you control
- Access to your domain's DNS settings

## Step 1: Environment Variables

Set these environment variables in your Replit project:

### Required
- `SENDGRID_API_KEY`: Your SendGrid API key (already configured)

### Optional (Recommended for Production)
- `SENDGRID_INBOUND_IP_VERIFICATION=true`: Enables IP allowlist verification for webhook security
- `INBOUND_EMAIL_SECRET`: Secret key for HMAC token hashing (use a strong random string)

Example:
```
SENDGRID_API_KEY=SG.your_api_key_here
SENDGRID_INBOUND_IP_VERIFICATION=true
INBOUND_EMAIL_SECRET=your-secret-key-here-change-in-production
```

## Step 2: Domain Setup

### 2.1 Choose a Subdomain
Choose a subdomain for inbound emails (e.g., `inbound.yourdomain.com`)

### 2.2 Configure MX Records
Add MX records to your domain's DNS settings:

```
Type: MX
Name: inbound (or your chosen subdomain)
Value: mx.sendgrid.net
Priority: 10
```

### 2.3 Verify Domain in SendGrid
1. Log into your SendGrid account
2. Go to Settings > Sender Authentication
3. Click "Authenticate Your Domain"
4. Follow the wizard to verify your domain

## Step 3: Configure SendGrid Inbound Parse

### 3.1 Access Inbound Parse Settings
1. In SendGrid, go to Settings > Inbound Parse
2. Click "Add Host & URL"

### 3.2 Configure the Webhook
- **Subdomain**: Enter your subdomain (e.g., `inbound`)
- **Domain**: Enter your domain (e.g., `yourdomain.com`)
- **Destination URL**: Enter your webhook URL: `https://your-repl-domain.replit.dev/api/email/inbound`
- **Check Spam**: ☑️ (recommended)
- **Send Raw**: ☐ (leave unchecked)

### 3.3 Save Configuration
Click "Add" to save your Inbound Parse configuration.

## Step 4: Generate User Email Addresses

For each user to receive their unique email address:

1. Get the user's ID from the database
2. Get the user's inbound email token (generated automatically)
3. Construct the email address: `u-{userId}-{token}@inbound.yourdomain.com`

Example: `u-123e4567-e89b-12d3-a456-426614174000-abc123def456@inbound.yourdomain.com`

## Step 5: Testing

### 5.1 Test Email Sending
Send a test email to a user's inbound email address with:
- **Subject**: Test Todo Creation
- **Body**: This should create a todo item in my workspace

### 5.2 Verify Todo Creation
1. Check the application logs for webhook processing
2. Verify a new todo was created in the user's private workspace
3. Check that the todo has the correct title (subject) and description (body)

### 5.3 Check Logs
Monitor the application logs for messages like:
```
[WEBHOOK] Successfully processed inbound email in XXXms - Created todo ABC123
```

## Troubleshooting

### Common Issues

#### 1. "Invalid recipient email format" Error
- **Cause**: The email address format is incorrect
- **Solution**: Ensure emails are sent to `u-{userId}-{token}@yourdomain.com` format

#### 2. "User not found or inbound email disabled" Error
- **Cause**: The user ID or token in the email address is invalid
- **Solution**: Verify the user exists and the token is correct

#### 3. "Unauthorized IP" Error (when IP verification is enabled)
- **Cause**: The webhook request is not coming from SendGrid's IP ranges
- **Solution**: Verify SendGrid Inbound Parse is configured correctly, or temporarily disable IP verification

#### 4. No webhook requests received
- **Cause**: DNS or SendGrid configuration issues
- **Solution**: 
  - Verify MX records are correctly configured
  - Check SendGrid Inbound Parse settings
  - Ensure webhook URL is accessible

### Debug Steps

1. **Check Environment Variables**
   ```bash
   # In Replit console
   echo $SENDGRID_API_KEY
   echo $SENDGRID_INBOUND_IP_VERIFICATION
   ```

2. **Test Webhook Endpoint**
   Send a test POST request to `/api/email/inbound` with sample SendGrid payload

3. **Check Application Logs**
   Look for detailed webhook processing logs in the console

4. **Verify DNS Configuration**
   ```bash
   nslookup -type=MX inbound.yourdomain.com
   ```

## Security Considerations

### IP Allowlist Verification
When `SENDGRID_INBOUND_IP_VERIFICATION=true`, the webhook verifies requests come from SendGrid's IP ranges:
- 149.72.172.0/24 through 149.72.179.0/24

### Token Security
- Each user has a unique token for their inbound email address
- Tokens are hashed using HMAC-SHA256 when `INBOUND_EMAIL_SECRET` is set
- Tokens prevent unauthorized todo creation

### Content Sanitization
- Email content is automatically sanitized to prevent XSS attacks
- HTML is stripped and converted to plain text for todo descriptions

## Advanced Configuration

### Custom Due Date Logic
By default, todos created from emails are due at 5:00 PM on the same day in the user's timezone. This can be customized in the `createTodoDueDate` function.

### Email Parsing Customization
The email parsing logic can be found in `server/email-inbound.ts` and can be customized for specific needs.

### Webhook Endpoint Details
- **URL**: `/api/email/inbound`
- **Method**: POST
- **Content-Type**: multipart/form-data
- **Response**: Always returns 200 OK to prevent retries

## Support

For additional help:
1. Check the application logs for detailed error messages
2. Verify all configuration steps have been completed
3. Test with simple email content first
4. Refer to SendGrid's official Inbound Parse documentation

Remember to test thoroughly in development before enabling in production!