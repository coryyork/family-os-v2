import twilio from 'twilio';
import { storage } from './storage';
import { getToolDefinitions, executeTool } from './ai-tools';
import OpenAI from 'openai';
import { db } from './db';
import { users, userCompanies, companies, teamMembers, teams } from '@shared/schema';
import { eq, sql, and } from 'drizzle-orm';

function getOpenAIClient(): OpenAI {
  const apiKey = process.env.OPENAI_API_KEY;
  if (!apiKey) {
    throw new Error('OPENAI_API_KEY is not set in environment');
  }
  return new OpenAI({ apiKey });
}

interface SMSConversationEntry {
  role: 'user' | 'assistant';
  content: string;
  timestamp: number;
}

interface SMSSession {
  conversation: SMSConversationEntry[];
  activeCompanyId: string;
  activeCompanyName: string;
}

const smsSessions = new Map<string, SMSSession>();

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
  const fromConnector = (creds.phoneNumber || '').trim();
  if (fromConnector) return fromConnector;
  const fromEnv = (process.env.TWILIO_PHONE_NUMBER || '').trim();
  if (fromEnv) return fromEnv;
  const err: any = new Error('Twilio phone number not configured');
  err.code = 'TWILIO_NO_FROM_NUMBER';
  throw err;
}

function maskPhone(phone: string | undefined | null): string {
  if (!phone) return '(none)';
  const s = String(phone);
  if (s.length <= 4) return '***' + s;
  return s.slice(0, 3) + '***' + s.slice(-2);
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

async function getUserOrgs(userId: string, userCompanyId?: string | null): Promise<Array<{ id: string; name: string }>> {
  const links = await db
    .select({
      id: companies.id,
      name: companies.name,
    })
    .from(userCompanies)
    .innerJoin(companies, eq(userCompanies.companyId, companies.id))
    .where(eq(userCompanies.userId, userId));

  if (links.length > 0) return links;

  if (userCompanyId) {
    const fallback = await db
      .select({ id: companies.id, name: companies.name })
      .from(companies)
      .where(eq(companies.id, userCompanyId));
    if (fallback.length > 0) {
      console.log(`[Twilio SMS] getUserOrgs fallback: using user.companyId ${userCompanyId} -> ${fallback[0].name}`);
      return fallback;
    }
  }

  const teamOrgs = await db
    .selectDistinct({ id: companies.id, name: companies.name })
    .from(teamMembers)
    .innerJoin(teams, eq(teamMembers.teamId, teams.id))
    .innerJoin(companies, eq(teams.companyId, companies.id))
    .where(eq(teamMembers.userId, userId));

  if (teamOrgs.length > 0) {
    console.log(`[Twilio SMS] getUserOrgs fallback: found ${teamOrgs.length} orgs via team memberships`);
    return teamOrgs;
  }

  return [];
}

async function getMostActiveOrg(userId: string, userOrgs: Array<{ id: string; name: string }>): Promise<{ id: string; name: string }> {
  if (userOrgs.length <= 1) return userOrgs[0];

  const counts = await db
    .select({
      companyId: teams.companyId,
      count: sql<number>`count(*)::int`,
    })
    .from(teamMembers)
    .innerJoin(teams, eq(teamMembers.teamId, teams.id))
    .where(eq(teamMembers.userId, userId))
    .groupBy(teams.companyId)
    .orderBy(sql`count(*) desc`);

  if (counts.length > 0) {
    const topCompanyId = counts[0].companyId;
    const match = userOrgs.find(o => o.id === topCompanyId);
    if (match) return match;
  }

  return userOrgs[0];
}

function getSession(userId: string): SMSSession | null {
  const session = smsSessions.get(userId);
  if (!session) return null;

  const now = Date.now();
  const filtered = session.conversation.filter(entry => now - entry.timestamp < CONVERSATION_TTL_MS);
  if (filtered.length > MAX_CONVERSATION_MESSAGES) {
    session.conversation = filtered.slice(-MAX_CONVERSATION_MESSAGES);
  } else {
    session.conversation = filtered;
  }
  return session;
}

function getOrCreateSession(userId: string, defaultCompanyId: string, defaultCompanyName: string): SMSSession {
  let session = getSession(userId);
  if (!session) {
    session = {
      conversation: [],
      activeCompanyId: defaultCompanyId,
      activeCompanyName: defaultCompanyName,
    };
    smsSessions.set(userId, session);
  }
  return session;
}

function addToConversation(userId: string, role: 'user' | 'assistant', content: string) {
  const session = smsSessions.get(userId);
  if (!session) return;

  session.conversation.push({ role, content, timestamp: Date.now() });

  if (session.conversation.length > MAX_CONVERSATION_MESSAGES * 2) {
    session.conversation = session.conversation.slice(-MAX_CONVERSATION_MESSAGES);
  }
}

function clearSession(userId: string) {
  smsSessions.delete(userId);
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

async function handleOrgSwitch(user: any, message: string, userOrgs: Array<{ id: string; name: string }>): Promise<string | null> {
  const lower = message.toLowerCase().trim();

  if (/^(?:switch\s*orgs?|change\s*orgs?|switch\s*organizations?|change\s*organizations?|switch$)$/i.test(lower)) {
    const session = smsSessions.get(user.id);
    const activeId = session?.activeCompanyId;
    const orgList = userOrgs.map(o =>
      o.id === activeId ? `${o.name} (active)` : o.name
    ).join('\n');
    return `Your organizations:\n${orgList}\n\nText "switch to [name]" to change.`;
  }

  const switchMatch = lower.match(/^(?:switch\s+(?:to\s+)?|use\s+|change\s+(?:to\s+)?(?:org(?:anization)?\s+)?)(.+)$/i);
  if (!switchMatch) return null;

  const requestedOrg = switchMatch[1].trim();

  const exactMatch = userOrgs.find(o => o.name.toLowerCase() === requestedOrg);
  if (exactMatch) {
    const session = smsSessions.get(user.id);
    if (session) {
      session.activeCompanyId = exactMatch.id;
      session.activeCompanyName = exactMatch.name;
    }
    console.log(`[Twilio SMS] Switched ${user.name} to org: ${exactMatch.name} (${exactMatch.id})`);
    return `Switched to "${exactMatch.name}". All actions will now apply to this organization.`;
  }

  const partialMatch = userOrgs.filter(o => o.name.toLowerCase().includes(requestedOrg));
  if (partialMatch.length === 1) {
    const match = partialMatch[0];
    const session = smsSessions.get(user.id);
    if (session) {
      session.activeCompanyId = match.id;
      session.activeCompanyName = match.name;
    }
    console.log(`[Twilio SMS] Switched ${user.name} to org: ${match.name} (${match.id})`);
    return `Switched to "${match.name}". All actions will now apply to this organization.`;
  }

  if (partialMatch.length > 1) {
    const orgList = partialMatch.map(o => `- ${o.name}`).join('\n');
    return `Multiple orgs match "${requestedOrg}". Which one?\n${orgList}\n\nText "switch to [exact name]" to switch.`;
  }

  const orgList = userOrgs.map(o => `- ${o.name}`).join('\n');
  return `I couldn't find an org matching "${requestedOrg}". Your organizations:\n${orgList}\n\nText "switch to [name]" to switch.`;
}

async function processAIMessage(user: any, message: string, activeCompanyId: string, activeCompanyName: string, userOrgs: Array<{ id: string; name: string }>): Promise<string> {
  if (!process.env.OPENAI_API_KEY) {
    console.error('[Twilio SMS] OPENAI_API_KEY is missing from environment');
    return "AI assistant is not configured. Please contact your administrator.";
  }

  const openai = getOpenAIClient();
  console.log('[Twilio SMS] OpenAI client initialized, starting AI processing...');

  const settings = await storage.getAISettings(user.id);
  const aiName = settings?.customName || "Zero";

  const scorecardMetrics = await storage.getScorecardLineItemsWithLatestEntries(user.id, activeCompanyId);
  const scorecardContext = scorecardMetrics
    .map(metric => {
      const latestValue = metric.latestEntry?.value || 'No data';
      const goalValue = metric.goalValue ? ` (Goal: ${metric.goalValue})` : '';
      const periodInfo = metric.periodInterval ? ` [${metric.periodInterval}]` : '';
      const unitSuffix = metric.unitType === 'currency' ? '$' : (metric.unitType === 'percentage' ? '%' : '');
      return `- ${metric.title}: ${unitSuffix}${latestValue}${goalValue}${periodInfo}`;
    })
    .join('\n');

  const orgChartSeats = await storage.getOrgChartSeatsByCompany(activeCompanyId);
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

  const userTimezone = user.timezone || 'America/New_York';
  const now = new Date();
  const currentDateStr = now.toLocaleDateString('en-US', {
    weekday: 'long', year: 'numeric', month: 'long', day: 'numeric',
    timeZone: userTimezone
  });
  const currentTimeStr = now.toLocaleTimeString('en-US', {
    hour: 'numeric', minute: '2-digit', hour12: true,
    timeZone: userTimezone
  });

  const orgListContext = userOrgs.length > 1
    ? `\nUSER'S ORGANIZATIONS: ${userOrgs.map(o => o.name).join(', ')}\nACTIVE ORGANIZATION: "${activeCompanyName}"\nAll actions (creating todos, viewing data, etc.) apply to the active org. If the user wants to work in a different org, tell them to text "switch to [org name]".`
    : '';

  const baseSystemPrompt = settings?.systemPrompt || `You are ${aiName}, a helpful AI assistant for the DayZero productivity platform.`;

  const systemPrompt = `${baseSystemPrompt}

IMPORTANT: You are responding via SMS text message. Keep responses CONCISE and SHORT. Avoid lengthy explanations. Use brief, clear language. No markdown formatting - plain text only. No bullet point symbols like • or -.

CURRENT DATE AND TIME: Today is ${currentDateStr}. The current time is ${currentTimeStr}.

You are assisting ${user.name} via SMS. They texted your number: +1 (606) 708-8966.
Currently working in organization: "${activeCompanyName}"${orgListContext}

USER DIRECTORY & CONTACT INFO: Use list_company_users to look up organization members.
CROSS-USER QUERIES: Use list_todos with assigneeId to query any team member's todos.

SCORECARD METRICS:
${scorecardContext || 'No scorecard metrics configured.'}

ACCOUNTABILITY CHART (for reference only - these are NOT teams):
The user holds these seats: ${userSeatInfo}
Full org chart: ${orgChartContext}
IMPORTANT: Accountability chart seats (Visionary, Integrator, Head of X, etc.) are ROLES, NOT teams. Never list seat names when asking which team a todo or issue belongs to.

ORGANIZATION SWITCHING:
- The user can switch between organizations by texting "switch to [org name]" or "switch orgs" to see their list.
- If the user asks to switch orgs, change orgs, or use a different org, tell them to text "switch to [org name]" or just "switch orgs" to see their options.
- You do NOT need any tool to switch orgs - the system handles it via text commands.

GOALS:
- "my goals" or "goals" = only goals assigned to this user (default behavior)
- "all goals" or "team goals" = all goals across the user's teams (use scope='all')
- To ask about another person's goals, pass their name as assigneeId

CREATING TODOS & ISSUES:
- When asked to create a todo or issue, you MUST call list_teams first to get the user's ACTUAL teams, then ask which team to add it to BEFORE calling create_todo or create_issue.
- NEVER list accountability chart seat names (like Visionary, Head of Engineering, etc.) as team options. Seats are roles on the org chart, NOT teams.
- Only use team names returned by the list_teams tool or from the create_todo/create_issue error response.
- Only call create_todo or create_issue AFTER you know the team.
- If the tool returns an error about team selection, relay the team options to the user and wait for their choice.

GOOGLE CHAT MESSAGING:
- When the user asks to send a Google Chat message to a space/room, you MUST call list_chat_spaces FIRST to get the list of available spaces and their exact spaceName values (e.g. "spaces/AAAA...").
- NEVER guess or fabricate a spaceName. You must use the EXACT spaceName returned by list_chat_spaces.
- Match the user's requested space by displayName, then use the corresponding spaceName when calling send_chat_message.
- For direct messages, use the recipientEmail parameter with the person's email (use list_company_users to find it).
- ALWAYS confirm the message content with the user before sending.
- If send_chat_message returns an error, tell the user what went wrong. Do NOT say the message was sent if the tool returned an error.

CRITICAL RULES:
- When asked to create a todo, ALWAYS use create_todo tool (but confirm team first)
- When asked to close/complete a todo, use find_and_close_todo tool
- Keep SMS responses under 300 words when possible
- Use plain text, no markdown or special formatting
- If user sends "reset" or "new chat", acknowledge and start fresh
- The user's timezone is ${userTimezone}. ALWAYS use this timezone when interpreting dates. "Today" means today in THEIR timezone, not UTC.
- When user asks about "due today", "today's tasks", or "my schedule today", use list_todos with filter "due_today" which includes BOTH todos due today AND overdue todos (past due dates still open)
- When user asks about overdue todos specifically, use list_todos with filter "overdue"`;

  const session = getSession(user.id);
  const conversationHistory = session?.conversation || [];
  addToConversation(user.id, 'user', message);

  const openaiMessages: any[] = [
    { role: 'system', content: systemPrompt },
    ...conversationHistory.map(entry => ({ role: entry.role, content: entry.content })),
    { role: 'user', content: message }
  ];

  const availableTools = getToolDefinitions();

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
      let hasToolFailure = false;

      for (const toolCall of choice.message.tool_calls) {
        try {
          const params = JSON.parse(toolCall.function.arguments);
          console.log(`[Twilio SMS] Executing tool: ${toolCall.function.name}`, params);

          const result = await executeTool(toolCall.function.name, params, {
            userId: user.id,
            companyId: activeCompanyId,
            userTimezone
          });

          if (result && typeof result === 'object' && result.success === false) {
            console.warn(`[Twilio SMS] Tool ${toolCall.function.name} returned failure:`, result.message);
            hasToolFailure = true;
          }

          let resultContent = JSON.stringify(result);
          const MAX_TOOL_RESULT_LENGTH = 12000;
          if (resultContent.length > MAX_TOOL_RESULT_LENGTH) {
            console.log(`[Twilio SMS] Tool result too large (${resultContent.length} chars), truncating for ${toolCall.function.name}`);
            if (Array.isArray(result)) {
              const stripped = result.map((item: any) => {
                const { milestones, teams, description, notes, content, body, transcript, ...essentials } = item;
                return essentials;
              });
              let limit = stripped.length;
              while (limit > 1 && JSON.stringify(stripped.slice(0, limit)).length > MAX_TOOL_RESULT_LENGTH) {
                limit = Math.floor(limit * 0.6);
              }
              const truncated = stripped.slice(0, limit);
              resultContent = JSON.stringify(truncated);
              if (truncated.length < result.length) {
                resultContent = `[${truncated.map(i => JSON.stringify(i)).join(',')}]\n(Showing ${truncated.length} of ${result.length} total. User can ask about specific items for details.)`;
              }
            } else {
              resultContent = JSON.stringify({ error: "Result too large. Please ask a more specific question, such as goals for a particular team." });
            }
          }

          toolMessages.push({
            role: 'tool',
            tool_call_id: toolCall.id,
            content: resultContent
          });
        } catch (toolError: any) {
          console.error(`[Twilio SMS] Tool error (${toolCall.function.name}):`, toolError?.message);
          hasToolFailure = true;
          toolMessages.push({
            role: 'tool',
            tool_call_id: toolCall.id,
            content: JSON.stringify({ error: toolError?.message || 'Tool execution failed' })
          });
        }
      }

      const extraMessages: any[] = [];
      if (hasToolFailure) {
        extraMessages.push({
          role: 'system',
          content: 'IMPORTANT: One or more tool calls above returned an error or success:false. You MUST report the failure to the user honestly. Do NOT claim the action was successful if the tool result shows it failed.'
        });
      }

      currentMessages = [
        ...currentMessages,
        { role: 'assistant', content: choice.message.content || '', tool_calls: choice.message.tool_calls },
        ...toolMessages,
        ...extraMessages
      ];
    }

    if (!fullResponse) {
      fullResponse = "I processed your request but couldn't generate a response. Please try again.";
    }

    addToConversation(user.id, 'assistant', fullResponse);
    return fullResponse;

  } catch (error: any) {
    const errorMsg = error?.message || 'Unknown error';
    const errorStatus = error?.status || error?.statusCode || 'N/A';
    console.error(`[Twilio SMS] AI processing error: status=${errorStatus} message=${errorMsg}`);
    console.error(`[Twilio SMS] Error stack:`, error?.stack?.substring(0, 800));
    console.error(`[Twilio SMS] Env check: OPENAI_API_KEY=${process.env.OPENAI_API_KEY ? 'SET' : 'MISSING'}, REPLIT_CONNECTORS_HOSTNAME=${process.env.REPLIT_CONNECTORS_HOSTNAME ? 'SET' : 'MISSING'}`);
    if (errorMsg.includes('maximum context length') || errorMsg.includes('token')) {
      return "Your request returned too much data. Try asking about something more specific, like goals for a particular team.";
    }
    if (errorMsg.includes('OPENAI_API_KEY')) {
      return "AI assistant is not configured in this environment. Please contact your administrator.";
    }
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

  const userOrgs = await getUserOrgs(user.id, user.companyId);
  const defaultOrg = await getMostActiveOrg(user.id, userOrgs);

  if (!defaultOrg) {
    return ["You don't appear to be a member of any organization. Please contact your administrator."];
  }

  const session = getOrCreateSession(user.id, defaultOrg.id, defaultOrg.name);

  const lowerBody = body.toLowerCase().trim();
  if (lowerBody === 'reset' || lowerBody === 'new chat') {
    clearSession(user.id);
    const orgNote = userOrgs.length > 1
      ? ` You're in "${defaultOrg.name}". Text "switch to [org name]" to change.`
      : '';
    return [`Hey ${user.name}! Conversation reset.${orgNote} What can I help you with?`];
  }

  if (lowerBody === 'orgs' || lowerBody === 'organizations' || lowerBody === 'list orgs') {
    const orgList = userOrgs.map(o =>
      o.id === session.activeCompanyId ? `${o.name} (active)` : o.name
    ).join('\n');
    return [`Your organizations:\n${orgList}\n\nText "switch to [name]" to change.`];
  }

  const switchResult = await handleOrgSwitch(user, body, userOrgs);
  if (switchResult) {
    return splitSMSMessage(switchResult);
  }

  console.log(`[Twilio SMS] Active org for ${user.name}: ${session.activeCompanyName} (${session.activeCompanyId})`);

  const response = await processAIMessage(user, body, session.activeCompanyId, session.activeCompanyName, userOrgs);
  return splitSMSMessage(response);
}

export async function sendSMS(to: string, body: string): Promise<void> {
  const client = await getTwilioClient();
  const fromNumber = await getTwilioPhoneNumber();

  const parts = splitSMSMessage(body);

  for (const part of parts) {
    try {
      await client.messages.create({
        to,
        from: fromNumber,
        body: part,
      });
    } catch (error: any) {
      console.error('[Twilio SMS] sendSMS failed', {
        code: error?.code,
        status: error?.status,
        moreInfo: error?.moreInfo,
        message: error?.message,
        to: maskPhone(to),
        from: maskPhone(fromNumber),
      });
      throw error;
    }
  }
}

export { getTwilioClient, getTwilioPhoneNumber, normalizePhoneNumber, findUserByPhoneNumber };
