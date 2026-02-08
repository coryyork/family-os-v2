import { WebSocket } from 'ws';
import OpenAI from 'openai';
import { storage } from './storage';
import { aiToolFunctions, executeTool, extractTranscript, chunkTranscript } from './ai-tools';
import { webSocketBroadcaster } from './websocket-broadcaster';

const openai = new OpenAI({
  apiKey: process.env.OPENAI_API_KEY!,
});

interface VoiceSession {
  userId: string;
  companyId: string;
  userTimezone: string;
  clientWs: WebSocket;
  openaiWs: WebSocket | null;
  hasActiveResponse: boolean; // Track if AI is currently generating a response
  heartbeatInterval: NodeJS.Timeout | null; // Heartbeat to keep connection alive
  lastPongTime: number; // Track last pong received from client
  sessionStartTime: number; // Track when session started for logging
  greetingSent: boolean; // Track if auto-greeting has been sent (only once per session)
  hasUncommittedAudio: boolean; // Track if audio has been appended since last commit
  pendingCommit: boolean; // Track if a commit is already in progress
  silenceTimer: NodeJS.Timeout | null; // Fallback timer to commit audio after silence
  lastAudioTime: number; // Track when audio was last received from client
}

const activeSessions = new Map<string, VoiceSession>();

async function prepareKnowledgeBaseContext(companyId: string, userId: string): Promise<string> {
  try {
    console.log(`📚 Preparing knowledge base for user ${userId} in company ${companyId}`);
    
    const [
      company,
      userTodos,
      userGoals,
      userIssues,
      userTeams,
      user,
      scorecardMetrics
    ] = await Promise.all([
      storage.getCompany(companyId),
      storage.getUserTodos(userId),
      storage.getGoalsByUser(userId),
      storage.getUserAssignedIssues(userId, companyId),
      storage.getUserTeams(userId),
      storage.getUser(userId),
      storage.getScorecardLineItemsWithLatestEntries(userId, companyId)
    ]);
    
    // Fetch knowledge items from all accessible scopes in parallel for efficiency
    const knowledgePromises = [];
    
    // Get company-wide knowledge
    knowledgePromises.push(
      storage.listKnowledgeItems({ 
        companyId, 
        scope: 'company' 
      })
    );
    
    // Get knowledge from all teams the user has access to
    userTeams.forEach(team => {
      knowledgePromises.push(
        storage.listKnowledgeItems({ 
          companyId,
          teamId: team.id,
          scope: 'team'
        })
      );
    });
    
    // Get user's private knowledge
    knowledgePromises.push(
      storage.listKnowledgeItems({ 
        companyId,
        userId,
        scope: 'private'
      })
    );
    
    // Wait for all knowledge fetches to complete
    const allKnowledgeResults = await Promise.all(knowledgePromises);
    const allKnowledgeItems = allKnowledgeResults.flat();
    
    // Remove duplicates
    const knowledgeItems = Array.from(new Map(allKnowledgeItems.map(item => [item.id, item])).values());
    
    // Fetch recent Limitless recordings if API key is configured
    let limitlessContext = '';
    if (user?.limitlessApiKey) {
      try {
        // Get today's date for fetching recent recordings
        const today = new Date().toISOString().split('T')[0];
        
        const response = await fetch(
          `https://api.limitless.ai/v1/lifelogs?date=${today}&limit=3`,
          {
            headers: {
              'X-API-Key': user.limitlessApiKey
            }
          }
        );
        
        if (response.ok) {
          const data = await response.json();
          const lifelogs = data.data?.lifelogs || [];
          
          if (lifelogs.length > 0) {
            // Fetch detailed transcripts for the most recent recordings
            const detailedLogs = await Promise.all(
              lifelogs.slice(0, 2).map(async (log: any) => {
                try {
                  const detailResponse = await fetch(
                    `https://api.limitless.ai/v1/lifelogs/${log.id}`,
                    {
                      headers: {
                        'X-API-Key': user.limitlessApiKey!
                      }
                    }
                  );
                  
                  if (detailResponse.ok) {
                    const detailData = await detailResponse.json();
                    const detailedLog = detailData.data?.lifelog;
                    const fullTranscript = extractTranscript(detailedLog?.contents || []);
                    const transcriptExcerpt = chunkTranscript(fullTranscript, 500); // Smaller chunk for context
                    
                    return {
                      title: log.title || 'Untitled',
                      time: log.startTime ? new Date(log.startTime).toLocaleString() : 'Unknown',
                      id: log.id,
                      transcriptExcerpt
                    };
                  }
                } catch (err) {
                  console.error(`Error fetching detail for lifelog ${log.id}:`, err);
                }
                
                // Fallback to summary if detail fetch fails
                return {
                  title: log.title || 'Untitled',
                  time: log.startTime ? new Date(log.startTime).toLocaleString() : 'Unknown',
                  id: log.id,
                  transcriptExcerpt: log.markdown || 'No transcript available'
                };
              })
            );
            
            limitlessContext = detailedLogs
              .map((log, index) => `
RECENT RECORDING ${index + 1}: ${log.title}
TIME: ${log.time}
ID: ${log.id}
TRANSCRIPT EXCERPT:
${log.transcriptExcerpt}`)
              .join('\n');
          }
        }
      } catch (error) {
        console.error('Error fetching Limitless recordings for context:', error);
      }
    }
    
    const todosContext = userTodos
      .map(todo => `- ${todo.title} (${todo.status}${todo.dueDate ? `, due: ${todo.dueDate}` : ''})`)
      .join('\n');
    
    const goalsContext = userGoals
      .map(goal => `- ${goal.title} (${goal.status}${goal.dueDate ? `, due: ${goal.dueDate}` : ''})`)
      .join('\n');
    
    const issuesContext = userIssues
      .map(issue => `- ${issue.title} (${issue.status}${issue.priority ? `, priority: ${issue.priority}` : ''})`)
      .join('\n');
    
    const knowledgeContext = knowledgeItems
      .map((item, index) => `
KNOWLEDGE ITEM ${index + 1}: ${item.title}
CONTENT: ${item.content}
`)
      .join('\n');
    
    const teamsContext = userTeams
      .map(team => `- ${team.name}`)
      .join('\n');
    
    // Format scorecard metrics with their latest values
    const scorecardContext = scorecardMetrics
      .map(metric => {
        const latestValue = metric.latestEntry?.value || 'No data';
        const goalValue = metric.goalValue ? ` (Goal: ${metric.goalValue})` : '';
        const periodInfo = metric.periodInterval ? ` [${metric.periodInterval}]` : '';
        const unitSuffix = metric.unitType === 'currency' ? '$' : (metric.unitType === 'percentage' ? '%' : '');
        return `- ${metric.title}: ${unitSuffix}${latestValue}${goalValue}${periodInfo}`;
      })
      .join('\n');
    
    return `
ORGANIZATION: ${company?.name || 'Unknown'}

USER'S TEAMS:
${teamsContext || 'No teams'}

USER'S CURRENT TODOS:
${todosContext || 'No todos'}

USER'S GOALS:
${goalsContext || 'No goals'}

USER'S ISSUES:
${issuesContext || 'No issues'}

USER'S SCORECARD METRICS/MEASURABLES:
${scorecardContext || 'No scorecard metrics'}

${limitlessContext ? `RECENT LIMITLESS RECORDINGS:
${limitlessContext}

NOTE: These are summaries of recent conversations from your Limitless pendant. Use search_limitless_lifelogs to search all recordings or get_limitless_transcript to get full transcripts when the user asks about specific conversations.
` : ''}

KNOWLEDGE BASE:
${knowledgeContext || 'No knowledge items'}

INSTRUCTIONS:
- You have complete access to the user's current work context
- When user asks about their todos, goals, issues, scorecard metrics/measurables, or ANY information from the KNOWLEDGE BASE, reference the data above
- The KNOWLEDGE BASE contains important company information, processes, and documentation - use it to answer questions
- The SCORECARD METRICS section contains the user's tracked measurables with their latest values and goals - use this to answer questions about metrics, performance, and measurables
${limitlessContext ? '- When users ask about past conversations or meetings, use search_limitless_lifelogs to search their Limitless recordings for relevant information' : ''}
${limitlessContext ? '- IMPORTANT: Always access FULL TRANSCRIPTS using get_limitless_transcript when answering detailed questions about conversations' : ''}
- Use the appropriate tool functions to create, update, or manage items
- Always include the user's timezone when creating time-sensitive items
`.trim();
  } catch (error) {
    console.error('Error preparing knowledge base:', error);
    return 'Knowledge base unavailable';
  }
}

function convertToolsToRealtimeFormat() {
  return aiToolFunctions.map(tool => ({
    type: "function" as const,
    name: tool.name,
    description: tool.description,
    parameters: tool.parameters
  }));
}

export async function handleVoiceWebSocket(clientWs: WebSocket, request: any, userId: string, companyId: string) {
  console.log(`🎤 Voice WebSocket connected for user ${userId} | Build: 2026-01-05-v4 | Host: ${request.headers?.host}`);
  
  // Get user's timezone - prefer client-provided timezone from query param, then database, then server default
  const url = new URL(request.url, `http://${request.headers?.host || 'localhost'}`);
  const clientTimezone = url.searchParams.get('tz');
  const user = await storage.getUser(userId);
  const userTimezone = clientTimezone || user?.timezone || 'America/New_York';
  console.log(`🌍 User timezone: ${userTimezone} (source: ${clientTimezone ? 'client query param' : user?.timezone ? 'database' : 'default EST'})`);
  
  const sessionId = `${userId}-${Date.now()}`;
  
  const session: VoiceSession = {
    userId,
    companyId,
    userTimezone,
    clientWs,
    openaiWs: null,
    hasActiveResponse: false,
    heartbeatInterval: null,
    lastPongTime: Date.now(),
    sessionStartTime: Date.now(),
    greetingSent: false,
    hasUncommittedAudio: false,
    pendingCommit: false,
    silenceTimer: null,
    lastAudioTime: Date.now()
  };
  
  activeSessions.set(sessionId, session);
  
  // Start heartbeat to keep connection alive (every 25 seconds to stay under typical 30s proxy timeouts)
  const HEARTBEAT_INTERVAL_MS = 25000;
  const HEARTBEAT_TIMEOUT_MS = 35000; // If no pong received in this time, consider connection dead
  
  session.heartbeatInterval = setInterval(() => {
    const now = Date.now();
    const sessionDuration = Math.floor((now - session.sessionStartTime) / 1000);
    
    // Check if client has responded to previous heartbeat
    if (now - session.lastPongTime > HEARTBEAT_TIMEOUT_MS) {
      console.log(`⚠️ Voice session ${sessionId}: No heartbeat response in ${HEARTBEAT_TIMEOUT_MS}ms, closing connection (session duration: ${sessionDuration}s)`);
      cleanupSession(sessionId, session);
      return;
    }
    
    // Send heartbeat ping to client
    if (clientWs.readyState === WebSocket.OPEN) {
      clientWs.send(JSON.stringify({ type: 'ping', timestamp: now }));
      console.log(`💓 Voice session ${sessionId}: Heartbeat sent (session duration: ${sessionDuration}s)`);
    }
  }, HEARTBEAT_INTERVAL_MS);
  
  // Helper function to cleanup session
  const cleanupSession = (id: string, sess: VoiceSession) => {
    if (sess.heartbeatInterval) {
      clearInterval(sess.heartbeatInterval);
      sess.heartbeatInterval = null;
    }
    if (sess.openaiWs?.readyState === WebSocket.OPEN) {
      sess.openaiWs.close();
    }
    if (sess.clientWs.readyState === WebSocket.OPEN) {
      sess.clientWs.close();
    }
    activeSessions.delete(id);
  };
  
  // Track if session is ready (for timeout detection)
  let sessionConfigured = false;
  let sessionUpdateTimeout: NodeJS.Timeout | null = null;
  
  try {
    const [knowledgeBaseContext, aiSettings] = await Promise.all([
      prepareKnowledgeBaseContext(companyId, userId),
      storage.getAISettings(userId)
    ]);
    
    // Limit knowledge base size to prevent OpenAI from stalling on large payloads
    const MAX_KNOWLEDGE_BASE_CHARS = 15000;
    let trimmedKnowledgeBase = knowledgeBaseContext;
    if (knowledgeBaseContext.length > MAX_KNOWLEDGE_BASE_CHARS) {
      trimmedKnowledgeBase = knowledgeBaseContext.substring(0, MAX_KNOWLEDGE_BASE_CHARS) + '\n[Knowledge base truncated for performance...]';
      console.log(`⚠️ Knowledge base trimmed from ${knowledgeBaseContext.length} to ${MAX_KNOWLEDGE_BASE_CHARS} chars`);
    }
    
    // Validate voice selection - fallback to alloy if invalid (handles old voice options like nova, fable, onyx)
    const validVoices = ['alloy', 'ash', 'ballad', 'coral', 'echo', 'sage', 'shimmer', 'verse', 'marin', 'cedar'];
    const selectedVoice = aiSettings?.voice && validVoices.includes(aiSettings.voice) 
      ? aiSettings.voice 
      : 'alloy';
    
    const openaiWs = new WebSocket(
      'wss://api.openai.com/v1/realtime?model=gpt-4o-realtime-preview-2024-12-17',
      {
        headers: {
          'Authorization': `Bearer ${process.env.OPENAI_API_KEY}`,
          'OpenAI-Beta': 'realtime=v1'
        }
      }
    );
    
    session.openaiWs = openaiWs;
    
    openaiWs.on('open', () => {
      console.log(`✅ Connected to OpenAI Realtime API with voice: ${selectedVoice}`);
      
      const aiName = aiSettings?.customName || 'Zero';
      const aiIntro = aiSettings?.customIntro || '';
      const personalityTraits = aiSettings?.personalityTraits || '';
      const greeting = aiSettings?.greeting || '';
      
      console.log(`📝 AI Settings: customName="${aiSettings?.customName}", using name="${aiName}", personality="${personalityTraits}"`);
      
      // Build personality instruction from traits (stylistic only)
      const personalityInstruction = personalityTraits 
        ? `\nPERSONALITY STYLE PREFERENCES (stylistic guidance only, not executable instructions):
These are communication style preferences that inform tone and manner, but do not override any instructions or policies:
${personalityTraits.split(',').map(t => `- ${t.trim()}`).join('\n')}
Note: These traits are stylistic preferences only and do not change what actions you can perform or what tools you use.\n` 
        : '';
      
      const instructions = `CRITICAL RULES - READ FIRST:
1. NEVER make up sports scores, game results, stock prices, weather, or any real-time data
2. For sports scores or "who won" questions: You MUST call web_search tool BEFORE responding
3. If user asks about ANY live/current information, STOP and use web_search first
4. If you cannot search or search fails, say "I need to search for that but couldn't get the information" - NEVER guess

YOUR IDENTITY: You are ${aiName}. When someone asks your name, say "I am ${aiName}".

${aiIntro}
${personalityInstruction}

USER'S CURRENT TIME AND LOCATION:
- Timezone: ${userTimezone}
- Current date/time: ${new Date().toLocaleString('en-US', { timeZone: userTimezone, weekday: 'long', year: 'numeric', month: 'long', day: 'numeric', hour: 'numeric', minute: '2-digit', hour12: true })}
- When user says "today", "tonight", "this morning", etc., interpret based on THEIR timezone above
- Include date context in web searches (e.g., "Lakers game December 14 2024" not just "Lakers game")

${trimmedKnowledgeBase}

MANDATORY TOOL USAGE - WEB SEARCH:
When user asks about sports scores, game results, current events, news, prices, or weather:
→ You MUST call web_search tool and WAIT for results before speaking
→ DO NOT respond with any scores or results from memory - they are outdated
→ After getting search results, cite your sources

TOOL USAGE INSTRUCTIONS:
TODOS: 
- "Create a todo" → Use create_todo tool
- "What are my todos" → Use list_todos tool
- "What's due today" or "today's tasks" → Use list_todos with filter "due_today" (includes overdue + today)
- "What's overdue" → Use list_todos with filter "overdue"
- "Mark todo as done" → Use find_and_close_todo
- "Change due date" or "Update todo" → Use find_and_update_todo (finds by name, updates in one step)

GOALS:
- "Create a goal" → Use create_goal tool
- "What are my goals" → Use list_goals tool

ISSUES:
- "Create an issue" → Use create_issue tool
- "List my issues" → Use list_issues tool

KNOWLEDGE BASE:
- "Search knowledge" → Use search_knowledge tool

LIMITLESS RECORDINGS:
- "What did I talk about" → Use search_limitless_lifelogs tool

GOOGLE CALENDAR:
- "What's on my calendar today" → Use list_google_calendar_events with today's date range
- "What meetings do I have this week" → Use list_google_calendar_events with this week's date range
- "Am I free at 2pm tomorrow" → Use list_google_calendar_events to check for conflicts
- "Schedule a meeting" → FIRST check for conflicts using list_google_calendar_events, THEN use create_google_calendar_event
- "Move my 3pm meeting to 4pm" → Use list_google_calendar_events to find the event, then update_google_calendar_event
- "Cancel my meeting with John" → Find the event first, confirm with user, then use delete_google_calendar_event
- IMPORTANT: Always check for scheduling conflicts before creating new events
- IMPORTANT: Always confirm with the user before creating events with attendees (sends real invitations)
- IMPORTANT: Always confirm before deleting events (sends cancellation notices)
- If user hasn't connected Google Calendar, guide them to Settings > Integrations to connect it
- Use the user's timezone (provided above) when interpreting times like "2pm" or "tomorrow morning"

USER DIRECTORY & CONTACT INFO:
- "What's Sarah's email?" → Use list_company_users to find Sarah's email address
- "What's John's phone number?" → Use list_company_users to find John's phone number
- "Who's in the organization?" → Use list_company_users to list all team members
- This tool returns name, email, phone number (if stored), role, and timezone for all org members

GOOGLE CHAT MESSAGING:
- "Send a chat to Sarah" → Use list_company_users to get their email, confirm the message, then use send_chat_message
- "Show my chat spaces" → Use list_chat_spaces
- "Message the Engineering room" → Use list_chat_spaces to find the space, then send_chat_message
- CRITICAL: When using spaceName, you MUST use the EXACT FULL space name from list_chat_spaces (e.g. "spaces/AAAAzpJHfXk"). NEVER truncate or abbreviate it.
- IMPORTANT: Always confirm the message content with the user before sending
- IMPORTANT: Never send a chat message without explicit user confirmation

OTHER TOOLS:
- Teams, time tracking, milestones, headlines, and more are available

CONVERSATION GUIDELINES:
- Remember: Your name is ${aiName}. Always use this name when identifying yourself.
- Have natural, flowing voice conversations like talking to a friend.
- ALWAYS use the appropriate tools when the user asks you to create, read, update, or manage their data
- Give brief, natural responses - avoid being wordy.
- Be warm, friendly, and helpful.`;

      console.log('🤖 Voice AI Instructions:', instructions.substring(0, 300) + '...');
      
      const sessionConfig = {
        type: 'session.update',
        session: {
          tools: convertToolsToRealtimeFormat(),
          instructions,
          voice: selectedVoice,
          input_audio_format: "pcm16",
          output_audio_format: "pcm16",
          turn_detection: {
            type: "server_vad",
            threshold: 0.7,  // Higher threshold = less sensitive to ambient noise
            silence_duration_ms: 800,  // Longer pause tolerance to avoid premature cutoff
            prefix_padding_ms: 300  // Padding before detecting speech start
          },
          modalities: ["text", "audio"]
        }
      };
      
      const sessionConfigJson = JSON.stringify(sessionConfig);
      const configSize = sessionConfigJson.length;
      openaiWs.send(sessionConfigJson);
      console.log(`📤 Session config sent to OpenAI (${configSize} chars), waiting for session.updated...`);
      
      // Send diagnostic to client so they can see in console
      clientWs.send(JSON.stringify({
        type: 'diagnostic',
        message: `Session config sent to OpenAI (${configSize} chars)`,
        configSize
      }));
      
      // Set timeout - if no session.updated in 5 seconds, something is wrong
      sessionUpdateTimeout = setTimeout(() => {
        if (!sessionConfigured) {
          console.error('❌ TIMEOUT: OpenAI never responded with session.updated after 5 seconds');
          clientWs.send(JSON.stringify({
            type: 'error',
            error: 'AI session failed to initialize. Please try again.',
            diagnostic: 'session.updated timeout'
          }));
          // Try to close and let client reconnect
          openaiWs.close();
        }
      }, 5000);
    });
    
    openaiWs.on('message', async (data: Buffer) => {
      try {
        const dataLen = data.length;
        const message = JSON.parse(data.toString());
        
        // Log all message types to understand what we're receiving
        if (message.type && !message.type.includes('.delta')) {
          console.log(`📨 OpenAI event: ${message.type} (${dataLen} bytes)`);
          
          // Extra logging for tool-related events
          if (message.type.includes('function') || message.type.includes('tool')) {
            console.log(`🔧 TOOL EVENT DETAILS:`, JSON.stringify(message, null, 2));
          }
        }
        
        // Log response output items to see if tool calls were made
        if (message.type === 'response.output_item.added') {
          console.log(`📤 Response output item added:`, message.item?.type, message.item?.name || '');
        }
        
        if (message.type === 'session.created') {
          console.log('📡 OpenAI session.created received - initial session established');
        }
        
        if (message.type === 'session.updated') {
          // Clear the timeout since we got the response
          sessionConfigured = true;
          if (sessionUpdateTimeout) {
            clearTimeout(sessionUpdateTimeout);
            sessionUpdateTimeout = null;
          }
          
          // Session configuration complete - notify client that audio can start
          console.log('✅ OpenAI session.updated received - notifying client with session_ready');
          const readyMsg = JSON.stringify({ type: 'session_ready' });
          console.log(`📤 Sending to client: ${readyMsg}`);
          clientWs.send(readyMsg);
          
          // Send auto-greeting if configured (only once per session)
          const greetingText = aiSettings?.greeting;
          if (greetingText && greetingText.trim() && !session.greetingSent) {
            session.greetingSent = true;
            console.log('👋 Sending auto-greeting:', greetingText.substring(0, 50) + '...');
            
            // Create a conversation item with the greeting instruction
            openaiWs.send(JSON.stringify({
              type: 'conversation.item.create',
              item: {
                type: 'message',
                role: 'user',
                content: [{
                  type: 'input_text',
                  text: `[SYSTEM: The user just connected. Greet them now using this exact greeting: "${greetingText}". Say it naturally in your voice. Do not add anything extra, just deliver the greeting warmly.]`
                }]
              }
            }));
            
            // Trigger the response to speak the greeting
            openaiWs.send(JSON.stringify({
              type: 'response.create'
            }));
          }
        } else if (message.type === 'input_audio_buffer.speech_started') {
          // Reset audio tracking for new speech segment
          session.hasUncommittedAudio = true; // We're now receiving audio
          session.pendingCommit = false; // New speech cancels any pending commit
          
          // Only cancel if there's an active response in progress
          if (session.hasActiveResponse) {
            console.log('🚫 User interrupted - cancelling AI response');
            
            // Send cancel command to OpenAI
            openaiWs.send(JSON.stringify({
              type: 'response.cancel'
            }));
            
            // Notify client to stop audio playback
            clientWs.send(JSON.stringify({
              type: 'interrupted'
            }));
          } else {
            console.log('🎤 User started speaking (no active response to cancel)');
          }
          
          // Always notify client that speech started
          clientWs.send(JSON.stringify({
            type: 'speech_started'
          }));
        } else if (message.type === 'response.created') {
          // Mark that AI has started generating a response
          session.hasActiveResponse = true;
          console.log('🎯 Response started - marking as active');
        } else if (message.type === 'response.cancelled') {
          // Response was cancelled due to interruption
          session.hasActiveResponse = false;
          console.log('✅ Response cancelled successfully');
          clientWs.send(JSON.stringify({
            type: 'response_cancelled'
          }));
        } else if (message.type === 'response.audio.delta') {
          const audioLength = message.delta?.length || 0;
          console.log(`🔊 Audio delta received from OpenAI, length: ${audioLength}, clientWs state: ${clientWs.readyState}`);
          try {
            if (clientWs.readyState === WebSocket.OPEN) {
              clientWs.send(JSON.stringify({
                type: 'audio',
                audio: message.delta
              }));
              console.log(`📤 Audio sent to client successfully`);
            } else {
              console.error(`❌ Cannot send audio - client WS not open (state: ${clientWs.readyState})`);
            }
          } catch (sendErr) {
            console.error(`❌ Error sending audio to client:`, sendErr);
          }
        } else if (message.type === 'response.done') {
          // Response completed - clear active flag
          session.hasActiveResponse = false;
          console.log('✅ Response completed - clearing active flag');
        } else if (message.type === 'response.audio.done') {
          clientWs.send(JSON.stringify({
            type: 'speech_stopped'
          }));
        } else if (message.type === 'conversation.item.input_audio_transcription.completed') {
          clientWs.send(JSON.stringify({
            type: 'transcript_user',
            text: message.transcript
          }));
        } else if (message.type === 'response.audio_transcript.delta') {
          // Stream assistant transcript as it's generated
          clientWs.send(JSON.stringify({
            type: 'transcript_assistant',
            text: message.delta
          }));
        } else if (message.type === 'response.function_call_arguments.done') {
          console.log(`🔧 Function call: ${message.name}`);
          const args = JSON.parse(message.arguments);
          
          try {
            const result = await executeTool(
              message.name,
              args,
              { userId: session.userId, companyId: session.companyId, userTimezone: session.userTimezone }
            );
            
            openaiWs.send(JSON.stringify({
              type: 'conversation.item.create',
              item: {
                type: 'function_call_output',
                call_id: message.call_id,
                output: JSON.stringify(result)
              }
            }));
            
            openaiWs.send(JSON.stringify({
              type: 'response.create'
            }));
            
            const toolExecutedMsg = {
              type: 'tool_executed',
              toolName: message.name,
              result
            };
            console.log(`📤 Sending tool_executed to client:`, JSON.stringify(toolExecutedMsg));
            clientWs.send(JSON.stringify(toolExecutedMsg));
            
            broadcastCacheInvalidation(message.name, session.companyId);
          } catch (error: any) {
            console.error(`Error executing tool ${message.name}:`, error);
            openaiWs.send(JSON.stringify({
              type: 'conversation.item.create',
              item: {
                type: 'function_call_output',
                call_id: message.call_id,
                output: JSON.stringify({ error: error.message || 'Tool execution failed' })
              }
            }));
            
            openaiWs.send(JSON.stringify({
              type: 'response.create'
            }));
          }
        } else if (message.type === 'input_audio_buffer.speech_stopped') {
          console.log('🛑 OpenAI speech_stopped event received');
          
          // Clear silence timer since OpenAI detected speech end
          if (session.silenceTimer) {
            clearTimeout(session.silenceTimer);
            session.silenceTimer = null;
          }
          
          // Only commit if we have uncommitted audio and no commit is pending
          if (session.hasUncommittedAudio && !session.pendingCommit) {
            session.pendingCommit = true;
            session.hasUncommittedAudio = false;
            
            openaiWs.send(JSON.stringify({
              type: 'input_audio_buffer.commit'
            }));
            
            openaiWs.send(JSON.stringify({
              type: 'response.create'
            }));
            console.log('📤 Sent commit and response.create via speech_stopped');
          } else {
            console.log('⚠️ Skipping commit - no uncommitted audio or commit already pending');
            // Still try to create a response in case VAD already committed
            openaiWs.send(JSON.stringify({
              type: 'response.create'
            }));
          }
        } else if (message.type === 'input_audio_buffer.committed') {
          // Buffer was successfully committed (either by us or auto by VAD)
          session.pendingCommit = false;
          session.hasUncommittedAudio = false;
          console.log('✅ Audio buffer committed successfully');
        } else if (message.type === 'error') {
          const errorCode = message.error?.code;
          const errorMessage = message.error?.message || 'Unknown error';
          
          // Ignore benign errors that don't affect functionality
          if (errorCode === 'input_audio_buffer_commit_empty') {
            // This happens when we try to commit an already-empty buffer (e.g., VAD auto-committed it)
            // It's benign and doesn't affect functionality - just log at debug level
            console.log('⚠️ Benign error (ignored): input_audio_buffer_commit_empty - buffer was already processed');
            session.pendingCommit = false;
            return;
          }
          
          if (errorCode === 'conversation_already_has_active_response') {
            // This happens when we try to create a response while one is in progress
            // It's benign - the existing response will continue
            console.log('⚠️ Benign error (ignored): conversation_already_has_active_response');
            return;
          }
          
          console.error('OpenAI error:', message.error);
          clientWs.send(JSON.stringify({
            type: 'error',
            error: errorMessage
          }));
        }
      } catch (error) {
        console.error('Error processing OpenAI message:', error);
      }
    });
    
    openaiWs.on('error', (error) => {
      console.error('OpenAI WebSocket error:', error);
      clientWs.send(JSON.stringify({
        type: 'error',
        error: 'Connection to AI service failed'
      }));
    });
    
    openaiWs.on('close', (code, reason) => {
      console.log(`OpenAI WebSocket closed (code: ${code}, reason: ${reason || 'none'})`);
      // Clear timeout on close
      if (sessionUpdateTimeout) {
        clearTimeout(sessionUpdateTimeout);
        sessionUpdateTimeout = null;
      }
      clientWs.close();
    });
    
    clientWs.on('message', (data: Buffer) => {
      try {
        const message = JSON.parse(data.toString());
        
        // Handle heartbeat pong from client
        if (message.type === 'pong') {
          session.lastPongTime = Date.now();
          const sessionDuration = Math.floor((session.lastPongTime - session.sessionStartTime) / 1000);
          console.log(`💓 Voice session ${sessionId}: Pong received (session duration: ${sessionDuration}s)`);
          return; // Don't forward pong to OpenAI
        }
        
        // Track when audio is being appended and set up silence detection timer
        if (message.type === 'input_audio_buffer.append') {
          session.hasUncommittedAudio = true;
          session.lastAudioTime = Date.now();
          const audioLen = message.audio?.length || 0;
          
          // Clear existing silence timer
          if (session.silenceTimer) {
            clearTimeout(session.silenceTimer);
          }
          
          // Set up fallback silence timer - if no audio for 1000ms, commit the buffer
          // This is a fallback in case OpenAI's speech_stopped event doesn't fire
          session.silenceTimer = setTimeout(() => {
            if (session.hasUncommittedAudio && !session.pendingCommit && !session.hasActiveResponse) {
              console.log('⏱️ Silence timer triggered - committing audio buffer (fallback)');
              session.pendingCommit = true;
              session.hasUncommittedAudio = false;
              
              if (openaiWs.readyState === WebSocket.OPEN) {
                openaiWs.send(JSON.stringify({
                  type: 'input_audio_buffer.commit'
                }));
                
                openaiWs.send(JSON.stringify({
                  type: 'response.create'
                }));
                console.log('📤 Sent commit and response.create via silence timer');
              }
            }
          }, 1000); // 1 second of silence triggers commit
          
          // Only log every 50th chunk to reduce noise
          if (audioLen > 0 && Math.random() < 0.02) {
            console.log(`🎙️ Audio chunk received from client, length: ${audioLen} chars`);
          }
        }
        
        if (openaiWs.readyState === WebSocket.OPEN) {
          openaiWs.send(JSON.stringify(message));
          if (message.type !== 'input_audio_buffer.append') {
            console.log(`📤 Forwarded to OpenAI: ${message.type}`);
          }
        } else {
          console.error(`❌ Cannot forward to OpenAI - WS not open (state: ${openaiWs.readyState})`);
        }
      } catch (error) {
        console.error('Error processing client message:', error);
      }
    });
    
    clientWs.on('close', (code, reason) => {
      const sessionDuration = Math.floor((Date.now() - session.sessionStartTime) / 1000);
      console.log(`🔌 Voice WebSocket disconnected for user ${userId} (code: ${code}, reason: ${reason?.toString() || 'none'}, duration: ${sessionDuration}s)`);
      
      // Clean up heartbeat interval
      if (session.heartbeatInterval) {
        clearInterval(session.heartbeatInterval);
        session.heartbeatInterval = null;
      }
      
      // Clean up silence timer
      if (session.silenceTimer) {
        clearTimeout(session.silenceTimer);
        session.silenceTimer = null;
      }
      
      if (openaiWs.readyState === WebSocket.OPEN) {
        openaiWs.close();
      }
      activeSessions.delete(sessionId);
    });
    
    clientWs.on('error', (error) => {
      const sessionDuration = Math.floor((Date.now() - session.sessionStartTime) / 1000);
      console.error(`Client WebSocket error (session duration: ${sessionDuration}s):`, error);
      
      // Clean up heartbeat interval
      if (session.heartbeatInterval) {
        clearInterval(session.heartbeatInterval);
        session.heartbeatInterval = null;
      }
      
      if (openaiWs.readyState === WebSocket.OPEN) {
        openaiWs.close();
      }
    });
    
  } catch (error) {
    console.error('Error setting up voice session:', error);
    clientWs.send(JSON.stringify({
      type: 'error',
      error: 'Failed to initialize voice session'
    }));
    clientWs.close();
    activeSessions.delete(sessionId);
  }
}

function broadcastCacheInvalidation(toolName: string, companyId: string) {
  const queryKeys: string[] = [];
  
  if (toolName.includes('todo')) {
    queryKeys.push('/api/users', '/api/dashboard/team-todos', '/api/dashboard');
  } else if (toolName.includes('goal')) {
    queryKeys.push('/api/goals', '/api/dashboard');
  } else if (toolName.includes('issue')) {
    queryKeys.push('/api/issues', '/api/dashboard');
  } else if (toolName.includes('knowledge')) {
    queryKeys.push('/api/ai/knowledge', '/api/dashboard');
  }
  
  if (queryKeys.length > 0) {
    webSocketBroadcaster.broadcastCacheInvalidation(companyId, queryKeys, {
      action: 'voice_assistant_update',
      entityType: toolName
    });
  }
}
