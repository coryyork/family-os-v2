import twilio from 'twilio';
import { storage } from './storage';
import { getToolDefinitions, executeTool } from './ai-tools';
import OpenAI from 'openai';
import { db } from './db';
import { users } from '@shared/schema';
import { eq, sql } from 'drizzle-orm';

const openai = new OpenAI({ apiKey: process.env.OPENAI_API_KEY });

interface SMSConversationEntry {
  role: 'user' | 'assistant';
  content: string;
  timestamp: number;
}

const smsConversations = new Map<string, SMSConversationEntry[]>();

const CONVERSATION_TTL_MS = 30 * 60 * 1000;
const MAX_CONVERSATION_MESSAGES = 20;

async function getTwilioCredentials() {
  const hostname = process.env.REPLIT_CONNECTORS_HOSTNAME;
  const xReplitToken = process.env.REPL_IDENTITY
    ? 'repl ' + process.env.REPL_IDENTITY
    : process.env.WEB_REPL_RENEWAL
    ? 'depl ' + process.env.WEB_REPL_RENEWAL
    : null;

  if (xReplitToken && hostname) {
    try {
      const res = await fetch(
        'https://' + hostname + '/api/v2/connection?include_secrets=true&connector_names=twilio',
        {
          headers: {
            'Accept': 'application/json',
            'X_REPLIT_TOKEN': xReplitToken
          }
        }
      );
      const data = await res.json();
      const connectionSettings = data.items?.[0];

      if (connectionSettings?.settings?.account_sid && connectionSettings?.settings?.api_key) {
        return {
          accountSid: connectionSettings.settings.account_sid,
          apiKey: connectionSettings.settings.api_key,
          apiKeySecret: connectionSettings.settings.api_key_secret,
          phoneNumber: connectionSettings.settings.phone_number,
          useApiKey: true
        };
      }
    } catch (e) {
      console.warn('[Twilio SMS] Connector lookup failed, falling back to env vars:', (e as Error).message);
    }
  }

  const accountSid = process.env.TWILIO_ACCOUNT_SID;
  const authToken = process.env.TWILIO_AUTH_TOKEN;
  const phoneNumber = process.env.TWILIO_PHONE_NUMBER;

  if (!accountSid || !authToken) {
    throw new Error('Twilio credentials not configured');
  }

  return { accountSid, authToken, phoneNumber, useApiKey: false };
}

async function getTwilioClient() {
  const creds = await getTwilioCredentials();
  if (creds.useApiKey) {
    return twilio(creds.apiKey!, creds.apiKeySecret!, { accountSid: creds.accountSid });
  }
  return twilio(creds.accountSid, creds.authToken!);
}

async function getTwilioPhoneNumber(): Promise<string> {
  const creds = await getTwilioCredentials();
  if (!creds.phoneNumber) {
    throw new Error('Twilio phone number not configured');
  }
  return creds.phoneNumber;
}

function normalizePhoneNumber(phone: string): string {
  let digits = phone.replace(/[^\d+]/g, '');
  if (!digits.startsWith('+')) {
    if (digits.length === 10) {
      digits = '+1' + digits;
    } else if (digits.length === 11 && digits.startsWith('1')) {
      digits = '+' + digits;
    } else {
      digits = '+' + digits;
    }
  }
  return digits;
}

async function findUserByPhoneNumber(incomingPhone: string) {
  const normalized = normalizePhoneNumber(incomingPhone);
  console.log(`[Twilio SMS] Looking up user by phone: ${normalized}`);

  const allUsers = await db.select().from(users).where(
    sql`${users.phoneNumber} IS NOT NULL AND ${users.phoneNumber} != ''`
  );

  for (const user of allUsers) {
    if (user.phoneNumber) {
      const userNormalized = normalizePhoneNumber(user.phoneNumber);
      if (userNormalized === normalized) {
        console.log(`[Twilio SMS] Found user: ${user.name} (${user.id})`);
        return user;
      }
    }
  }

  console.log(`[Twilio SMS] No user found for phone: ${normalized}`);
  return null;
}

function getConversationHistory(userId: string): SMSConversationEntry[] {
  const history = smsConversations.get(userId) || [];
  const now = Date.now();
  const filtered = history.filter(entry => now - entry.timestamp < CONVERSATION_TTL_MS);

  if (filtered.length > MAX_CONVERSATION_MESSAGES) {
    return filtered.slice(-MAX_CONVERSATION_MESSAGES);
  }
  return filtered;
}

function addToConversation(userId: string, role: 'user' | 'assistant', content: string) {
  const history = smsConversations.get(userId) || [];
  history.push({ role, content, timestamp: Date.now() });

  if (history.length > MAX_CONVERSATION_MESSAGES * 2) {
    smsConversations.set(userId, history.slice(-MAX_CONVERSATION_MESSAGES));
  } else {
    smsConversations.set(userId, history);
  }
}

function clearConversation(userId: string) {
  smsConversations.delete(userId);
}

function splitSMSMessage(text: string, maxLength: number = 1500): string[] {
  if (text.length <= maxLength) return [text];

  const parts: string[] = [];
  let remaining = text;

  while (remaining.length > 0) {
    if (remaining.length <= maxLength) {
      parts.push(remaining);
      break;
    }

    let splitAt = remaining.lastIndexOf('\n', maxLength);
    if (splitAt < maxLength * 0.3) {
      splitAt = remaining.lastIndexOf('. ', maxLength);
    }
    if (splitAt < maxLength * 0.3) {
      splitAt = remaining.lastIndexOf(' ', maxLength);
    }
    if (splitAt < maxLength * 0.3) {
      splitAt = maxLength;
    }

    parts.push(remaining.substring(0, splitAt + 1).trim());
    remaining = remaining.substring(splitAt + 1).trim();
  }

  if (parts.length > 1) {
    return parts.map((part, i) => `(${i + 1}/${parts.length}) ${part}`);
  }
  return parts;
}

async function processAIMessage(user: any, message: string): Promise<string> {
  if (!process.env.OPENAI_API_KEY) {
    return "AI assistant is not configured. Please contact your administrator.";
  }

  const settings = await storage.getAISettings(user.id);
  const aiName = settings?.customName || "Zero";

  const scorecardMetrics = await storage.getScorecardLineItemsWithLatestEntries(user.id, user.companyId);
  const scorecardContext = scorecardMetrics
    .map(metric => {
      const latestValue = metric.latestEntry?.value || 'No data';
      const goalValue = metric.goalValue ? ` (Goal: ${metric.goalValue})` : '';
      const periodInfo = metric.periodInterval ? ` [${metric.periodInterval}]` : '';
      const unitSuffix = metric.unitType === 'currency' ? '$' : (metric.unitType === 'percentage' ? '%' : '');
      return `- ${metric.title}: ${unitSuffix}${latestValue}${goalValue}${periodInfo}`;
    })
    .join('\n');

  const orgChartSeats = await storage.getOrgChartSeatsByCompany(user.companyId);
  const userSeats = orgChartSeats.filter(seat =>
    seat.assignedUsers?.some((u: any) => u.id === user.id) || seat.assignedUserId === user.id
  );
  const userSeatInfo = userSeats.length > 0
    ? userSeats.map(seat => {
        const roles = seat.roles?.map((r: any) => r.title).join(', ') || 'No specific roles defined';
        return `- ${seat.title}: ${roles}`;
      }).join('\n')
    : 'No seats assigned';

  const orgChartContext = orgChartSeats.length > 0
    ? orgChartSeats.map(seat => {
        const assignedNames = seat.assignedUsers?.map((u: any) => u.name).join(', ') ||
                              (seat.assignedUser as any)?.name || 'Unassigned';
        const roles = seat.roles?.map((r: any) => r.title).join(', ') || 'No roles';
        const parentSeat = seat.parentSeatId ? orgChartSeats.find(s => s.id === seat.parentSeatId)?.title : null;
        const reportsTo = parentSeat ? ` (reports to: ${parentSeat})` : '';
        return `- ${seat.title}: ${assignedNames}${reportsTo}\n  Responsibilities: ${roles}`;
      }).join('\n')
    : 'No accountability chart configured';

  const now = new Date();
  const currentDateStr = now.toLocaleDateString('en-US', {
    weekday: 'long', year: 'numeric', month: 'long', day: 'numeric'
  });
  const currentTimeStr = now.toLocaleTimeString('en-US', {
    hour: 'numeric', minute: '2-digit', hour12: true
  });

  const baseSystemPrompt = settings?.systemPrompt || `You are ${aiName}, a helpful AI assistant for the DayZero productivity platform.`;

  const systemPrompt = `${baseSystemPrompt}

IMPORTANT: You are responding via SMS text message. Keep responses CONCISE and SHORT. Avoid lengthy explanations. Use brief, clear language. No markdown formatting - plain text only. No bullet point symbols like • or -.

CURRENT DATE AND TIME: Today is ${currentDateStr}. The current time is ${currentTimeStr}.

You are assisting ${user.name} via SMS. They texted the DayZero assistant number.

USER DIRECTORY & CONTACT INFO: Use list_company_users to look up organization members.
CROSS-USER QUERIES: Use list_todos with assigneeId to query any team member's todos.

SCORECARD METRICS:
${scorecardContext || 'No scorecard metrics configured.'}

ACCOUNTABILITY CHART:
The user holds these seats: ${userSeatInfo}
Full org chart: ${orgChartContext}

CRITICAL RULES:
- When asked to create a todo, ALWAYS use create_todo tool
- When asked to close/complete a todo, use find_and_close_todo tool
- Keep SMS responses under 300 words when possible
- Use plain text, no markdown or special formatting
- If user sends "reset" or "new chat", acknowledge and start fresh`;

  const conversationHistory = getConversationHistory(user.id);
  addToConversation(user.id, 'user', message);

  if (message.toLowerCase().trim() === 'reset' || message.toLowerCase().trim() === 'new chat') {
    clearConversation(user.id);
    return `Hey ${user.name}! Conversation reset. What can I help you with?`;
  }

  const openaiMessages: any[] = [
    { role: 'system', content: systemPrompt },
    ...conversationHistory.map(entry => ({ role: entry.role, content: entry.content })),
    { role: 'user', content: message }
  ];

  const availableTools = getToolDefinitions();
  const userTimezone = user.timezone || 'UTC';

  try {
    let fullResponse = '';
    let roundCount = 0;
    const maxRounds = 5;
    let currentMessages = openaiMessages;

    while (roundCount < maxRounds) {
      roundCount++;

      const completion = await openai.chat.completions.create({
        model: 'gpt-4o',
        messages: currentMessages,
        tools: availableTools.length > 0 ? availableTools : undefined,
        temperature: 0.7,
      });

      const choice = completion.choices[0];

      if (choice.message.content) {
        fullResponse += choice.message.content;
      }

      if (!choice.message.tool_calls || choice.message.tool_calls.length === 0) {
        break;
      }

      const toolMessages: any[] = [];

      for (const toolCall of choice.message.tool_calls) {
        try {
          const params = JSON.parse(toolCall.function.arguments);
          console.log(`[Twilio SMS] Executing tool: ${toolCall.function.name}`, params);

          const result = await executeTool(toolCall.function.name, params, {
            userId: user.id,
            companyId: user.companyId,
            userTimezone
          });

          toolMessages.push({
            role: 'tool',
            tool_call_id: toolCall.id,
            content: JSON.stringify(result)
          });
        } catch (toolError: any) {
          console.error(`[Twilio SMS] Tool error (${toolCall.function.name}):`, toolError?.message);
          toolMessages.push({
            role: 'tool',
            tool_call_id: toolCall.id,
            content: JSON.stringify({ error: toolError?.message || 'Tool execution failed' })
          });
        }
      }

      currentMessages = [
        ...currentMessages,
        { role: 'assistant', content: choice.message.content || '', tool_calls: choice.message.tool_calls },
        ...toolMessages
      ];
    }

    if (!fullResponse) {
      fullResponse = "I processed your request but couldn't generate a response. Please try again.";
    }

    addToConversation(user.id, 'assistant', fullResponse);
    return fullResponse;

  } catch (error: any) {
    console.error('[Twilio SMS] AI processing error:', error?.message);
    return "Sorry, I ran into an issue processing your request. Please try again.";
  }
}

export async function handleIncomingSMS(from: string, body: string): Promise<string[]> {
  console.log(`[Twilio SMS] Incoming message from ${from}: "${body.substring(0, 100)}"`);

  const user = await findUserByPhoneNumber(from);

  if (!user) {
    return [
      "Hi! I'm Zero, the DayZero AI assistant. I don't recognize your phone number. " +
      "Please make sure your phone number is saved in your DayZero user settings, then try again."
    ];
  }

  console.log(`[Twilio SMS] Processing message for user: ${user.name} (${user.id})`);

  const response = await processAIMessage(user, body);
  return splitSMSMessage(response);
}

export async function sendSMS(to: string, body: string): Promise<void> {
  const client = await getTwilioClient();
  const fromNumber = await getTwilioPhoneNumber();

  const parts = splitSMSMessage(body);

  for (const part of parts) {
    await client.messages.create({
      to,
      from: fromNumber,
      body: part
    });
  }
}

export { getTwilioClient, getTwilioPhoneNumber, normalizePhoneNumber, findUserByPhoneNumber };
