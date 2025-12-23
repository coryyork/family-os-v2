// SMS notifications using Twilio Replit connector
import twilio from 'twilio';

let connectionSettings: any;
let cachedClient: ReturnType<typeof twilio> | null = null;
let cachedFromNumber: string | null = null;

async function getCredentials() {
  const hostname = process.env.REPLIT_CONNECTORS_HOSTNAME;
  const xReplitToken = process.env.REPL_IDENTITY 
    ? 'repl ' + process.env.REPL_IDENTITY 
    : process.env.WEB_REPL_RENEWAL 
    ? 'depl ' + process.env.WEB_REPL_RENEWAL 
    : null;

  if (!xReplitToken) {
    throw new Error('X_REPLIT_TOKEN not found for repl/depl');
  }

  connectionSettings = await fetch(
    'https://' + hostname + '/api/v2/connection?include_secrets=true&connector_names=twilio',
    {
      headers: {
        'Accept': 'application/json',
        'X_REPLIT_TOKEN': xReplitToken
      }
    }
  ).then(res => res.json()).then(data => data.items?.[0]);

  if (!connectionSettings || (!connectionSettings.settings.account_sid || !connectionSettings.settings.api_key || !connectionSettings.settings.api_key_secret)) {
    throw new Error('Twilio not connected');
  }
  return {
    accountSid: connectionSettings.settings.account_sid,
    apiKey: connectionSettings.settings.api_key,
    apiKeySecret: connectionSettings.settings.api_key_secret,
    phoneNumber: connectionSettings.settings.phone_number
  };
}

async function getTwilioClient(): Promise<ReturnType<typeof twilio> | null> {
  try {
    if (cachedClient) return cachedClient;
    
    const { accountSid, apiKey, apiKeySecret, phoneNumber } = await getCredentials();
    cachedClient = twilio(apiKey, apiKeySecret, { accountSid });
    cachedFromNumber = phoneNumber;
    return cachedClient;
  } catch (error) {
    console.warn('⚠️ Twilio credentials not configured. SMS notifications will not be sent.');
    return null;
  }
}

async function getTwilioFromPhoneNumber(): Promise<string | null> {
  if (cachedFromNumber) return cachedFromNumber;
  
  try {
    const { phoneNumber } = await getCredentials();
    cachedFromNumber = phoneNumber;
    return phoneNumber;
  } catch (error) {
    return null;
  }
}

function isValidE164PhoneNumber(phoneNumber: string | null | undefined): boolean {
  if (!phoneNumber) return false;
  const e164Regex = /^\+[1-9]\d{1,14}$/;
  return e164Regex.test(phoneNumber);
}

// Base URL for the application
// Priority: APP_URL env var > REPLIT env vars > localhost fallback
function getBaseUrl(): string {
  // Check for custom APP_URL first (production custom domain)
  if (process.env.APP_URL) {
    return process.env.APP_URL.replace(/\/$/, ''); // Remove trailing slash
  }
  
  // Fall back to Replit environment variables
  const replitUrl = process.env.REPLIT_DEPLOYMENT_URL || process.env.REPLIT_DEV_DOMAIN;
  if (replitUrl) {
    return replitUrl.startsWith('http') ? replitUrl : `https://${replitUrl}`;
  }
  return 'https://localhost:5000';
}

export async function sendGoalMentionSMS(
  recipientPhone: string,
  recipientName: string,
  commenterName: string,
  goalTitle: string,
  goalId: string
): Promise<boolean> {
  const twilioClient = await getTwilioClient();
  const fromNumber = await getTwilioFromPhoneNumber();
  
  if (!twilioClient || !fromNumber || !isValidE164PhoneNumber(recipientPhone)) {
    console.log(`📱 Skipping SMS to ${recipientName}: ${!twilioClient ? 'Twilio not configured' : !fromNumber ? 'No from number' : 'Invalid phone number'}`);
    return false;
  }

  try {
    const baseUrl = getBaseUrl();
    const goalUrl = `${baseUrl}/goal/${goalId}`;
    
    const message = await twilioClient.messages.create({
      body: `${commenterName} mentioned you in a comment on goal "${goalTitle}". View details: ${goalUrl}`,
      to: recipientPhone,
      from: fromNumber
    });

    console.log(`📱 Goal mention SMS sent to ${recipientName}: ${message.sid}`);
    return true;
  } catch (error) {
    console.error(`❌ Failed to send goal mention SMS to ${recipientName}:`, error);
    return false;
  }
}

export async function sendIssueMentionSMS(
  recipientPhone: string,
  recipientName: string,
  commenterName: string,
  issueTitle: string,
  issueId: string
): Promise<boolean> {
  const twilioClient = await getTwilioClient();
  const fromNumber = await getTwilioFromPhoneNumber();
  
  if (!twilioClient || !fromNumber || !isValidE164PhoneNumber(recipientPhone)) {
    console.log(`📱 Skipping SMS to ${recipientName}: ${!twilioClient ? 'Twilio not configured' : !fromNumber ? 'No from number' : 'Invalid phone number'}`);
    return false;
  }

  try {
    const baseUrl = getBaseUrl();
    const issueUrl = `${baseUrl}/issue/${issueId}`;
    
    const message = await twilioClient.messages.create({
      body: `${commenterName} mentioned you in a comment on issue "${issueTitle}". View details: ${issueUrl}`,
      to: recipientPhone,
      from: fromNumber
    });

    console.log(`📱 Issue mention SMS sent to ${recipientName}: ${message.sid}`);
    return true;
  } catch (error) {
    console.error(`❌ Failed to send issue mention SMS to ${recipientName}:`, error);
    return false;
  }
}

export async function sendTodoMentionSMS(
  recipientPhone: string,
  recipientName: string,
  commenterName: string,
  todoTitle: string,
  todoId: string
): Promise<boolean> {
  const twilioClient = await getTwilioClient();
  const fromNumber = await getTwilioFromPhoneNumber();
  
  if (!twilioClient || !fromNumber || !isValidE164PhoneNumber(recipientPhone)) {
    console.log(`📱 Skipping SMS to ${recipientName}: ${!twilioClient ? 'Twilio not configured' : !fromNumber ? 'No from number' : 'Invalid phone number'}`);
    return false;
  }

  try {
    const baseUrl = getBaseUrl();
    const todoUrl = `${baseUrl}/todo/${todoId}`;
    
    const message = await twilioClient.messages.create({
      body: `${commenterName} mentioned you in a comment on todo "${todoTitle}". View details: ${todoUrl}`,
      to: recipientPhone,
      from: fromNumber
    });

    console.log(`📱 Todo mention SMS sent to ${recipientName}: ${message.sid}`);
    return true;
  } catch (error) {
    console.error(`❌ Failed to send todo mention SMS to ${recipientName}:`, error);
    return false;
  }
}

export async function sendTodoAssignmentSMS(
  recipientPhone: string,
  recipientName: string,
  assignerName: string,
  todoTitle: string,
  todoId: string,
  dueDate?: string,
  isReassignment: boolean = false
): Promise<boolean> {
  const twilioClient = await getTwilioClient();
  const fromNumber = await getTwilioFromPhoneNumber();
  
  if (!twilioClient || !fromNumber || !isValidE164PhoneNumber(recipientPhone)) {
    console.log(`📱 Skipping SMS to ${recipientName}: ${!twilioClient ? 'Twilio not configured' : !fromNumber ? 'No from number' : 'Invalid phone number'}`);
    return false;
  }

  try {
    const action = isReassignment ? 'reassigned' : 'assigned';
    const baseUrl = getBaseUrl();
    const todoUrl = `${baseUrl}/todo/${todoId}`;
    
    let messageBody = `${assignerName} ${action} a todo to you: "${todoTitle}"`;
    
    if (dueDate) {
      const formattedDate = new Date(dueDate).toLocaleDateString('en-US', { 
        month: 'short', 
        day: 'numeric', 
        year: 'numeric' 
      });
      messageBody += ` (Due: ${formattedDate})`;
    }

    messageBody += `. View details: ${todoUrl}`;

    const message = await twilioClient.messages.create({
      body: messageBody,
      to: recipientPhone,
      from: fromNumber
    });

    console.log(`📱 Todo assignment SMS sent to ${recipientName}: ${message.sid}`);
    return true;
  } catch (error) {
    console.error(`❌ Failed to send todo assignment SMS to ${recipientName}:`, error);
    return false;
  }
}
