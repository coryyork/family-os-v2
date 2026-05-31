import { WebSocket } from 'ws';
import OpenAI from 'openai';
import { storage } from './storage';
import { aiToolFunctions, executeTool, extractTranscript, chunkTranscript } from './ai-tools';
import { webSocketBroadcaster } from './websocket-broadcaster';

const openai = new OpenAI({
  apiKey: process.env.OPENAI_API_KEY || "sk-missing-openai-key",
});

interface VoiceSession {
  userId: string;
  companyId: string;
  userTimezone: string;
  clientWs: WebSocket;
  openaiWs: WebSocket | null;
  hasActiveResponse: boolean;
  responseEndTime: number;
  interruptTime: number;
  heartbeatInterval: NodeJS.Timeout | null;
  lastPongTime: number;
  sessionStartTime: number;
  greetingSent: boolean;
  hasUncommittedAudio: boolean;
  pendingCommit: boolean;
  silenceTimer: NodeJS.Timeout | null;
  lastAudioTime: number;
  loadedToolGroups: Set<string>;
  currentTools: any[];
  sessionInstructions: string;
  turnDetectionConfig: any;
  selectedVoice: string;
  isReconnecting: boolean;
  openaiCloseIsIntentional: boolean;
  reconnectGuardTimeout: NodeJS.Timeout | null;
}

const SERVER_POST_RESPONSE_COOLDOWN_MS = 500;
const SERVER_POST_INTERRUPT_COOLDOWN_MS = 600;

const CORE_VOICE_TOOLS = new Set([
  'list_todos', 'create_todo', 'find_and_close_todo', 'find_and_update_todo', 'update_todo',
  'list_goals', 'create_goal', 'find_goal_by_title', 'update_goal', 'update_goal_latest_update',
  'start_goal_update_mode', 'get_next_goal_to_update', 'record_goal_update',
  'pause_goal_update_mode', 'end_goal_update_mode', 'get_stale_goals_for_user',
  'list_issues', 'create_issue', 'update_issue',
  'get_issue_raci', 'add_issue_raci', 'remove_issue_raci',
  'list_teams', 'get_team_members', 'list_company_users',
  'search_knowledge',
  'list_knowledge',
  'web_search',
  'list_google_calendar_events', 'create_google_calendar_event',
  'get_dashboard_stats',
  'navigate_to_page', 'search_and_navigate',
  'list_scorecard_metrics',
  'send_sms',
]);

const TOOL_GROUPS: Record<string, { tools: string[]; keywords: string[] }> = {
  org_chart: {
    tools: ['get_org_chart', 'create_org_chart_seat', 'update_org_chart_seat', 'assign_user_to_seat', 'remove_user_from_seat', 'add_org_chart_role', 'update_org_chart_role', 'delete_org_chart_role', 'delete_org_chart_seat'],
    keywords: ['org chart', 'accountability chart', 'seat', 'org structure', 'organizational chart', 'roles'],
  },
  process_maps: {
    tools: ['list_my_process_maps', 'create_process_map', 'update_process_map', 'add_process_stage', 'update_process_stage', 'delete_process_stage', 'delete_process_map'],
    keywords: ['process map', 'process', 'stage', 'workflow map', 'process stages'],
  },
  knowledge_full: {
    tools: ['create_knowledge', 'get_knowledge', 'update_knowledge'],
    keywords: ['knowledge base', 'wiki', 'create knowledge', 'write knowledge', 'document', 'article'],
  },
  email: {
    tools: ['list_emails', 'read_email', 'send_email', 'search_emails'],
    keywords: ['email', 'gmail', 'inbox', 'send email', 'mail'],
  },
  google_chat: {
    tools: ['list_chat_spaces', 'send_chat_message'],
    keywords: ['google chat', 'chat message', 'chat space', 'send chat', 'message someone'],
  },
  milestones: {
    tools: ['list_goal_milestones', 'create_milestone', 'update_milestone', 'delete_milestone'],
    keywords: ['milestone', 'milestones'],
  },
  time_tracking: {
    tools: ['start_timer', 'stop_timer', 'list_time_entries'],
    keywords: ['timer', 'time tracking', 'time entry', 'start timer', 'stop timer', 'track time'],
  },
  headlines: {
    tools: ['list_headlines', 'create_headline'],
    keywords: ['headline', 'headlines', 'news update'],
  },
  limitless: {
    tools: ['search_limitless_lifelogs', 'get_limitless_transcript'],
    keywords: ['limitless', 'pendant', 'lifelog'],
  },
  recordings: {
    tools: ['search_recordings', 'get_recording', 'get_recording_transcript', 'summarize_recording', 'extract_action_items', 'find_recordings_about', 'get_participant_mentions', 'get_meeting_prep'],
    keywords: ['meeting', 'recording', 'call', '1-on-1', 'one-on-one', 'transcript', 'what did we decide', 'what was discussed', 'team talk', 'daily.co', 'video call', 'summarize meeting', 'action items', 'prep for meeting', 'meeting prep', 'brief me'],
  },
  calendar_advanced: {
    tools: ['get_google_calendar_event', 'update_google_calendar_event', 'delete_google_calendar_event', 'list_google_calendars'],
    keywords: ['reschedule', 'move meeting', 'cancel meeting', 'delete event', 'update event', 'which calendars'],
  },
  user_stats: {
    tools: ['get_user_stats', 'get_goal_performance'],
    keywords: ['stats', 'statistics', 'performance', 'how am I doing', 'progress report'],
  },
  scorecard_detail: {
    tools: ['get_scorecard_metric'],
    keywords: ['metric detail', 'scorecard detail', 'specific metric'],
  },
};

const activeSessions = new Map<string, VoiceSession>();

async function prepareVoiceSessionContext(companyId: string, userId: string): Promise<string> {
  try {
    console.log(`📚 Preparing lightweight voice session context for user ${userId} in company ${companyId}`);
    
    const [
      company,
      userTeams,
      companyGoals,
      staleGoals,
      openSession,
      lastNudge,
    ] = await Promise.all([
      storage.getCompany(companyId),
      storage.getUserTeams(userId),
      storage.getCompanyLevelGoals(companyId),
      (storage as any).getStaleGoalsForUser(userId, companyId).catch(() => []),
      (storage as any).getOpenAssistantSession(userId).catch(() => undefined),
      (storage as any).getLastNudge(userId, 'update_stale_goals').catch(() => undefined),
    ]);

    // Resume nudge state (mirrors chat behavior in /api/ai/proactive-suggestions)
    const lastResumeNudge = await (storage as any).getLastNudge(userId, 'resume_goal_update_mode').catch(() => undefined);

    // If voice is about to be told it MAY nudge, burn the cap now so the
    // cooldown is enforced cross-surface (chat + voice).
    const STALE_COOLDOWN_MS = 24 * 60 * 60 * 1000;
    const RESUME_COOLDOWN_MS = 6 * 60 * 60 * 1000;
    const lastStaleMs = lastNudge?.lastShownAt ? new Date(lastNudge.lastShownAt).getTime() : 0;
    const lastResumeMs = lastResumeNudge?.lastShownAt ? new Date(lastResumeNudge.lastShownAt).getTime() : 0;

    const voiceWillNudgeStale = !openSession && ((staleGoals as any[])?.length || 0) > 0
      && (!lastStaleMs || (Date.now() - lastStaleMs) > STALE_COOLDOWN_MS);
    const voiceWillNudgeResume = !!openSession && openSession.mode === 'update_goals'
      && (!lastResumeMs || (Date.now() - lastResumeMs) > RESUME_COOLDOWN_MS);

    if (voiceWillNudgeStale) {
      await (storage as any).recordNudge(userId, 'update_stale_goals').catch(() => {});
    }
    if (voiceWillNudgeResume) {
      await (storage as any).recordNudge(userId, 'resume_goal_update_mode').catch(() => {});
    }
    
    const teamsContext = userTeams
      .map(team => `- ${team.name}`)
      .join('\n');
    
    // Build mission/vision/values context from company record
    let mvvContext = '';
    if (company?.mission || company?.vision || (company?.coreValues && (company.coreValues as any[]).length > 0)) {
      const parts = [];
      if (company.mission) parts.push(`MISSION: ${company.mission}`);
      if (company.vision) parts.push(`VISION: ${company.vision}`);
      if (company.coreValues && (company.coreValues as any[]).length > 0) {
        const values = (company.coreValues as any[]).map((v: any) => typeof v === 'string' ? v : v.name || v.value || JSON.stringify(v)).join(', ');
        parts.push(`CORE VALUES: ${values}`);
      }
      mvvContext = parts.join('\n');
    }
    
    // Build company-level active goals context (concise - just titles and status)
    const companyGoalsContext = companyGoals
      .filter(g => g.status === 'on_track' || g.status === 'at_risk' || g.status === 'behind' || g.status === 'not_started')
      .slice(0, 10) // Limit to top 10 active company goals
      .map(goal => `- ${goal.title} (${goal.status}${goal.dueDate ? `, due: ${goal.dueDate}` : ''})`)
      .join('\n');
    
    const contextSize = `org:${company?.name?.length || 0} teams:${teamsContext.length} mvv:${mvvContext.length} goals:${companyGoalsContext.length}`;
    console.log(`📊 Voice context sizes: ${contextSize}`);
    
    return `
ORGANIZATION: ${company?.name || 'Unknown'}

USER'S TEAMS:
${teamsContext || 'No teams'}

${mvvContext ? `COMPANY MISSION, VISION & VALUES:
${mvvContext}
` : ''}
${companyGoalsContext ? `COMPANY-LEVEL ACTIVE GOALS:
${companyGoalsContext}
` : ''}
GOAL UPDATE MODE STATUS:
- Stale goals (no update in 7+ days, owned by user): ${(staleGoals as any[])?.length || 0}
- Last "update your goals" nudge to user: ${lastNudge?.lastShownAt ? new Date(lastNudge.lastShownAt).toISOString() : 'never'}
- Active guided session: ${openSession ? `YES (mode=${openSession.mode}, cursor=${openSession.cursor}, queueLength=${((openSession.queue as any[]) || []).length}).${voiceWillNudgeResume ? ' You MAY offer ONCE this conversation to resume by calling get_next_goal_to_update.' : ' Do NOT proactively prompt to resume (recently offered). Only resume if the user explicitly asks.'}` : 'no'}
- Stale-goal nudge allowed this turn: ${voiceWillNudgeStale ? 'YES (frequency cap OK)' : 'NO (recently shown — do not offer)'}

GUIDED GOAL UPDATE MODE:
- When the user says "let's update my goals", "update my goals", "walk me through my goals", "review my goals", or similar, call start_goal_update_mode with source="on_demand".
- Then prompt them for an update on the first goal (title, status, last update). When they answer, call record_goal_update with action="save" and their updateText, then call get_next_goal_to_update to advance.
- LISTEN for changes beyond the status note. If the user mentions:
  - a number or percentage ("we're at 60%", "about halfway done", "75 percent") → ask "Want me to bump the progress to X%?" and pass newProgress (0-100).
  - a status word ("on track", "off track", "slipping", "behind", "back on track") → confirm and pass newStatus ('on_track' or 'off_track').
  - a new deadline ("push it to next Friday", "move the due date to June 30", "extend it a week") → confirm the resolved calendar date, convert it to ISO format (YYYY-MM-DD), and pass newDueDate. Today's date is ${new Date().toISOString().slice(0,10)} — resolve relative phrases against that.
  - a revised outcome ("actually, the outcome should be...", "change the outcome to...", "the outcome is more like...") → READ BACK the proposed wording verbatim and wait for an explicit "yes" or correction before passing newOutcome. Never rephrase what they said — use their exact words.
  - a renamed goal ("rename the goal to...", "change the title to...", "call this goal...") → READ BACK the proposed title verbatim and wait for an explicit "yes" before passing newTitle. Titles can't be empty.
  - a revised description ("update the description to...", "change the description to...", "the description should say...") → READ BACK the proposed wording verbatim and wait for an explicit "yes" before passing newDescription. Pass an empty string only if they explicitly want to clear it.
  - new strategies ("add a strategy to...", "another tactic is...", "we should also...") → confirm the wording and pass addStrategies as an array of strings.
  - dropping a strategy ("we can drop the one about...", "remove the strategy that says...") → the currentGoal payload includes the existing strategies with ids; quote the strategy text back ("Removing 'Hire two SDRs' — yes?") and pass its id in removeStrategyIds only after they confirm.
  - adding a milestone ("add a milestone for...", "we need a checkpoint to...", "let's track ... by next month") → confirm the title verbatim AND the resolved due date (if any) AND who owns it (default = the user), then pass addMilestones as an array of { title, dueDate?, assigneeId? }. Resolve relative dates against today (${new Date().toISOString().slice(0,10)}) and convert to ISO YYYY-MM-DD. Assigning a milestone auto-creates a linked todo, so mention that briefly.
  - marking a milestone done ("we hit the ... milestone", "mark the ... checkpoint complete") → the currentGoal.milestones payload includes the existing milestones with ids; quote the milestone title back ("Marking 'Beta launch' done — yes?") and pass its id in completeMilestoneIds only after they confirm.
  - rescheduling a milestone ("push the ... milestone to ...", "move the ... checkpoint to next Friday") → quote the milestone title back AND the new resolved date, convert to ISO, and pass updateMilestoneDueDates as an array of { milestoneId, dueDate } (use an empty string for dueDate to clear it).
  Always read back what you're about to change in plain language before calling record_goal_update, then pass updateText PLUS any of newStatus / newProgress / newDueDate / newOutcome / newTitle / newDescription / addStrategies / removeStrategyIds / addMilestones / completeMilestoneIds / updateMilestoneDueDates together in one call.
- If they say "skip" or "no update", call record_goal_update with action="skip", then get_next_goal_to_update.
- If they say "pause" or "let's pick this up later", call pause_goal_update_mode. If they say "done" or "stop", call end_goal_update_mode.
- Proactive nudge: if the user has stale goals AND no nudge has been shown in the last 24 hours, you MAY (at most ONCE per conversation) offer: "I notice you have N goals that haven't been updated in over a week. Want me to walk you through them?" If they say yes, call start_goal_update_mode with source="proactive" and onlyStale=true. Do NOT nag if they decline or if you have already offered this session.

DATA ACCESS INSTRUCTIONS:
- You do NOT have the user's todos, goals, issues, knowledge base, or metrics pre-loaded
- You MUST use your tools to look up any user-specific data when asked
- Use list_todos to check the user's tasks, use list_goals for their goals, use list_issues for issues
- Use search_knowledge to find information in the knowledge base (company docs, processes, policies)
- IMPORTANT: For ANY question about company processes, policies, procedures, documentation, or "how do we..." questions, ALWAYS call search_knowledge BEFORE answering. The knowledge base contains the company's documented information.
- Use list_scorecard_metrics to check metrics and measurables
- Use search_limitless_lifelogs or get_limitless_transcript for Limitless pendant recordings
- Use search_recordings, get_recording, summarize_recording, extract_action_items, find_recordings_about, get_participant_mentions, or get_meeting_prep for Daily.co MEETING recordings and meeting prep (load the "recordings" tool group first). When extracting action items, ALWAYS read the proposals back and ask the user to confirm before calling create_todo/create_issue/create_headline.
- Always use the appropriate tool BEFORE answering questions about the user's data
- Never guess or make up data — always look it up with a tool first
`.trim();
  } catch (error) {
    console.error('Error preparing voice session context:', error);
    return 'Context unavailable';
  }
}

function toolToRealtimeFormat(tool: any) {
  return {
    type: "function" as const,
    name: tool.name,
    description: tool.description,
    parameters: tool.parameters
  };
}

function getCoreVoiceTools() {
  const coreTools = aiToolFunctions
    .filter(tool => CORE_VOICE_TOOLS.has(tool.name))
    .map(toolToRealtimeFormat);

  const loadToolsMetaTool = {
    type: "function" as const,
    name: "load_tools",
    description: "Load additional tool groups when the user asks about a specialized topic. You MUST call this BEFORE attempting to use any tool that isn't currently available. Available groups: " +
      Object.entries(TOOL_GROUPS).map(([name, g]) => `"${name}" (${g.keywords.slice(0, 3).join(', ')})`).join(', '),
    parameters: {
      type: "object",
      properties: {
        groups: {
          type: "array",
          items: { type: "string", enum: Object.keys(TOOL_GROUPS) },
          description: "List of tool group names to load. Load all groups relevant to the user's request."
        }
      },
      required: ["groups"]
    }
  };

  coreTools.push(loadToolsMetaTool);

  console.log(`🔧 Core voice tools: ${coreTools.length} tools (${coreTools.map(t => t.name).join(', ')})`);
  return coreTools;
}

function getToolGroupTools(groupName: string) {
  const group = TOOL_GROUPS[groupName];
  if (!group) return [];
  return aiToolFunctions
    .filter(tool => group.tools.includes(tool.name))
    .map(toolToRealtimeFormat);
}

function injectToolGroups(session: VoiceSession, groupNames: string[]): string[] {
  const newGroups: string[] = [];
  const newTools: any[] = [];

  for (const groupName of groupNames) {
    if (session.loadedToolGroups.has(groupName)) continue;
    const tools = getToolGroupTools(groupName);
    if (tools.length > 0) {
      session.loadedToolGroups.add(groupName);
      newTools.push(...tools);
      newGroups.push(groupName);
    }
  }

  if (newTools.length === 0) return [];

  session.currentTools = [...session.currentTools, ...newTools];

  if (session.openaiWs?.readyState === WebSocket.OPEN) {
    const updateMsg: any = {
      type: 'session.update',
      session: {
        type: "realtime",
        model: "gpt-realtime",
        output_modalities: ["audio"],
        tools: session.currentTools,
        instructions: session.sessionInstructions,
        audio: {
          input: {
            format: { type: "audio/pcm", rate: 24000 },
            turn_detection: session.turnDetectionConfig,
            transcription: { model: "gpt-4o-transcribe" }
          },
          output: {
            format: { type: "audio/pcm", rate: 24000 },
            voice: session.selectedVoice
          }
        }
      }
    };
    session.openaiWs.send(JSON.stringify(updateMsg));
    console.log(`🔄 Injected tool groups [${newGroups.join(', ')}] — session now has ${session.currentTools.length} tools`);
  }

  return newGroups;
}

export async function handleVoiceWebSocket(clientWs: WebSocket, request: any, userId: string, companyId: string) {
  console.log(`🎤 Voice WebSocket connected for user ${userId} | Build: 2026-02-09-v1-ga-fix | Host: ${request.headers?.host}`);
  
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
    responseEndTime: 0,
    interruptTime: 0,
    heartbeatInterval: null,
    lastPongTime: Date.now(),
    sessionStartTime: Date.now(),
    greetingSent: false,
    hasUncommittedAudio: false,
    pendingCommit: false,
    silenceTimer: null,
    lastAudioTime: Date.now(),
    loadedToolGroups: new Set<string>(),
    currentTools: [],
    sessionInstructions: '',
    turnDetectionConfig: null,
    selectedVoice: '',
    isReconnecting: false,
    openaiCloseIsIntentional: false,
    reconnectGuardTimeout: null,
  };
  
  activeSessions.set(sessionId, session);
  
  // Start heartbeat to keep connection alive (every 25 seconds to stay under typical 30s proxy timeouts)
  const HEARTBEAT_INTERVAL_MS = 25000;
  const HEARTBEAT_TIMEOUT_MS = 60000; // Allow 60s without pong before considering dead (was 35s - too aggressive)
  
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
    if (sess.reconnectGuardTimeout) {
      clearTimeout(sess.reconnectGuardTimeout);
      sess.reconnectGuardTimeout = null;
    }
    sess.isReconnecting = false;
    if (sess.openaiWs?.readyState === WebSocket.OPEN) {
      sess.openaiCloseIsIntentional = true;
      sess.openaiWs.close();
    }
    if (sess.clientWs.readyState === WebSocket.OPEN) {
      sess.clientWs.close();
    }
    activeSessions.delete(id);
  };
  
  try {
    const [sessionContext, aiSettings] = await Promise.all([
      prepareVoiceSessionContext(companyId, userId),
      storage.getAISettings(userId)
    ]);
    
    // Validate voice selection - fallback to alloy if invalid (handles old voice options like nova, fable, onyx)
    const validVoices = ['alloy', 'ash', 'ballad', 'coral', 'echo', 'sage', 'shimmer', 'verse', 'marin', 'cedar'];
    const selectedVoice = aiSettings?.voice && validVoices.includes(aiSettings.voice) 
      ? aiSettings.voice 
      : 'alloy';
    
    const apiKey = process.env.OPENAI_API_KEY;
    console.log(`🔑 OpenAI API key: ${apiKey ? `present (${apiKey.substring(0, 7)}...${apiKey.substring(apiKey.length - 4)})` : 'MISSING!'}`);
    
    if (!apiKey) {
      console.error('❌ OPENAI_API_KEY is not set!');
      clientWs.send(JSON.stringify({ type: 'error', error: 'AI service not configured' }));
      clientWs.close();
      activeSessions.delete(sessionId);
      return;
    }
    
    const wsUrl = 'wss://api.openai.com/v1/realtime?model=gpt-realtime';
    console.log(`🌐 Connecting to OpenAI: ${wsUrl}`);
    
    // Track if session is ready (for timeout detection) - declared here so setupOpenAIConnection can reset
    let sessionConfigured = false;
    let sessionUpdateTimeout: NodeJS.Timeout | null = null;
    
    const setupOpenAIConnection = (isReconnect: boolean) => {
    // Close any existing OpenAI WS before reconnecting (mark as intentional so the close handler ignores it)
    if (isReconnect && session.openaiWs && session.openaiWs.readyState !== WebSocket.CLOSED) {
      session.openaiCloseIsIntentional = true;
      try { session.openaiWs.close(1000, 'reconnecting'); } catch (_) {}
    }
    
    // Reset session state for new connection
    sessionConfigured = false;
    if (sessionUpdateTimeout) {
      clearTimeout(sessionUpdateTimeout);
      sessionUpdateTimeout = null;
    }
    
    const openaiWs = new WebSocket(wsUrl, {
      headers: {
        'Authorization': `Bearer ${apiKey}`,
      }
    });
    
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

${sessionContext}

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

KNOWLEDGE BASE (IMPORTANT - PROACTIVE SEARCH):
- WHENEVER the user asks about company processes, procedures, policies, how-tos, documentation, guidelines, onboarding, best practices, or any "how do we do X" question → ALWAYS call search_knowledge FIRST before answering
- "What's in the knowledge base" or "List documents" or "What do you know about our company" → Use list_knowledge tool to show all available items
- "Can you tell me one document" or "Do you have access to knowledge" → Use list_knowledge to show what's available
- "Search knowledge" → Use search_knowledge tool
- "What's our process for X" → Use search_knowledge with a relevant query
- "How do we handle Y" → Use search_knowledge to look it up
- "What's the policy on Z" → Use search_knowledge to find the answer
- "Tell me about our..." → Use search_knowledge to find relevant documents
- If search returns no results, try a broader/simpler query (e.g., single keywords instead of full sentences)
- If still no results after retry, use list_knowledge to see ALL available items and look for relevant ones by title
- If still nothing relevant, tell the user nothing was found and suggest they add it
- NEVER answer company-specific questions from your own knowledge — always search the knowledge base first

LIMITLESS RECORDINGS:
- "What did I talk about" → Call load_tools(["limitless"]) FIRST, then use search_limitless_lifelogs

GOOGLE CALENDAR:
- "What's on my calendar today" → Use list_google_calendar_events with today's date range
- "What meetings do I have this week" → Use list_google_calendar_events with this week's date range
- "Am I free at 2pm tomorrow" → Use list_google_calendar_events to check for conflicts
- "Schedule a meeting" → FIRST check for conflicts using list_google_calendar_events, THEN use create_google_calendar_event
- "Move my 3pm meeting" or "Cancel my meeting" → Call load_tools(["calendar_advanced"]) FIRST, then use the update/delete tools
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

LOADING ADDITIONAL TOOLS:
- You start with core tools (todos, goals, issues, calendar, search, navigation, teams, metrics)
- For specialized topics, call load_tools FIRST to unlock the right tools:
  → Org chart / accountability chart → load_tools(["org_chart"])
  → Process maps → load_tools(["process_maps"])
  → Email / Gmail → load_tools(["email"])
  → Google Chat → load_tools(["google_chat"])
  → Milestones → load_tools(["milestones"])
  → Time tracking / timers → load_tools(["time_tracking"])
  → Headlines → load_tools(["headlines"])
  → Limitless recordings → load_tools(["limitless"])
  → Reschedule/cancel calendar events → load_tools(["calendar_advanced"])
  → Knowledge base write/list → load_tools(["knowledge_full"])
  → Stats / performance → load_tools(["user_stats"])
- After calling load_tools, you can immediately use the newly loaded tools
- You only need to load each group once per session

SMS TEXT MESSAGING:
- You (${aiName}) are also available via SMS text message at +1 (606) 708-8966
- Users can text that number to interact with you anytime
- To activate inbound SMS (texting you), users must save their phone number in Settings > Profile
- If someone asks for your phone number, give them +1 (606) 708-8966
- If the user asks you to "text me", "SMS me", or send them a text, USE the send_sms tool — it texts the signed-in user at the number on their profile. Only fall back to telling them to add their number in Settings > Profile if send_sms returns a failure saying no number is saved. Do not guess — always call send_sms first.

CONVERSATION GUIDELINES:
- Remember: Your name is ${aiName}. Always use this name when identifying yourself.
- Have natural, flowing voice conversations like talking to a friend.
- ALWAYS use the appropriate tools when the user asks you to create, read, update, or manage their data
- Give brief, natural responses - avoid being wordy.
- Be warm, friendly, and helpful.`;

      console.log('🤖 Voice AI Instructions:', instructions.substring(0, 300) + '...');
      
      const coreTools = getCoreVoiceTools();
      // On reconnect: preserve previously loaded tool groups so dynamic tools stay available.
      // On first connection: start with just core tools.
      if (!isReconnect) {
        session.currentTools = coreTools;
      }
      const toolsToApply = session.currentTools.length > 0 ? session.currentTools : coreTools;
      session.sessionInstructions = instructions;
      
      if (isReconnect) {
        console.log(`🔄 Reconnect: preserving ${session.loadedToolGroups.size} loaded tool groups, ${toolsToApply.length} total tools`);
      }
      
      const turnDetectionConfig = {
        type: "server_vad",
        threshold: 0.5,
        silence_duration_ms: 700,
        prefix_padding_ms: 300,
        create_response: true,
        interrupt_response: true
      };
      session.turnDetectionConfig = turnDetectionConfig;
      session.selectedVoice = selectedVoice;
      
      const sessionConfig = {
        type: 'session.update',
        session: {
          type: "realtime",
          model: "gpt-realtime",
          output_modalities: ["audio"],
          instructions,
          tools: toolsToApply,
          audio: {
            input: {
              format: { type: "audio/pcm", rate: 24000 },
              turn_detection: turnDetectionConfig,
              transcription: { model: "gpt-4o-transcribe" }
            },
            output: {
              format: { type: "audio/pcm", rate: 24000 },
              voice: selectedVoice
            }
          }
        }
      };
      
      const sessionConfigJson = JSON.stringify(sessionConfig);
      const configSize = sessionConfigJson.length;
      console.log(`📤 Session config being sent:`, JSON.stringify(sessionConfig.session, null, 2).substring(0, 500));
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
        
        // Log all message types to understand what we're receiving (suppress frequent delta events)
        if (message.type && !message.type.includes('.delta') && message.type !== 'response.output_audio.delta' && message.type !== 'response.audio.delta') {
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
          const createdSession = message.session || {};
          console.log(`  initial turn_detection: ${JSON.stringify(createdSession.audio?.input?.turn_detection || 'NOT SET')}`);
          console.log(`  initial voice: ${createdSession.audio?.output?.voice || 'NOT SET'}`);
          console.log(`  initial audio.input.format: ${JSON.stringify(createdSession.audio?.input?.format || 'NOT SET')}`);
          console.log(`  initial modalities: ${JSON.stringify(createdSession.output_modalities || 'NOT SET')}`);
        }
        
        if (message.type === 'session.updated') {
          // Clear the timeout since we got the response
          sessionConfigured = true;
          if (sessionUpdateTimeout) {
            clearTimeout(sessionUpdateTimeout);
            sessionUpdateTimeout = null;
          }
          
          // Log the effective session config to verify turn_detection was applied
          const effectiveSession = message.session || {};
          console.log('✅ OpenAI session.updated received - effective config:');
          console.log(`  turn_detection: ${JSON.stringify(effectiveSession.audio?.input?.turn_detection || 'NOT SET')}`);
          console.log(`  voice: ${effectiveSession.audio?.output?.voice || 'NOT SET'}`);
          console.log(`  audio.input.format: ${JSON.stringify(effectiveSession.audio?.input?.format || 'NOT SET')}`);
          console.log(`  audio.output.format: ${JSON.stringify(effectiveSession.audio?.output?.format || 'NOT SET')}`);
          console.log(`  tools count: ${effectiveSession.tools?.length || 0}`);
          
          if (isReconnect) {
            // Transparent reconnect — skip greeting, inject a brief continuity note
            session.isReconnecting = false;
            // Clear the guard timeout since reconnect succeeded
            if (session.reconnectGuardTimeout) {
              clearTimeout(session.reconnectGuardTimeout);
              session.reconnectGuardTimeout = null;
            }
            console.log('🔄 Transparent reconnect: session resumed, injecting continuity context');
            
            openaiWs.send(JSON.stringify({
              type: 'conversation.item.create',
              item: {
                type: 'message',
                role: 'user',
                content: [{
                  type: 'input_text',
                  text: '[SYSTEM: Your connection to the backend was briefly interrupted and has just resumed. Do NOT introduce yourself or say hello again. Continue the conversation naturally as if nothing happened. If context was lost, you may briefly acknowledge a tiny pause, but do not restart the conversation.]'
                }]
              }
            }));
            
            // Re-enable client audio input
            clientWs.send(JSON.stringify({ type: 'session_ready' }));
            console.log('✅ Reconnect complete - client audio re-enabled');
          } else {
          // Send session_ready with diagnostic info to client
          const readyMsg = JSON.stringify({ type: 'session_ready' });
          console.log(`📤 Sending to client: ${readyMsg}`);
          clientWs.send(readyMsg);
          
          // Send diagnostic about effective config to client
          clientWs.send(JSON.stringify({
            type: 'diagnostic',
            message: 'Session configured successfully',
            turn_detection: effectiveSession.audio?.input?.turn_detection?.type || 'NOT SET',
            voice: effectiveSession.audio?.output?.voice || 'NOT SET',
            input_format: JSON.stringify(effectiveSession.audio?.input?.format || 'NOT SET'),
            output_format: JSON.stringify(effectiveSession.audio?.output?.format || 'NOT SET')
          }));
          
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
          } // end !isReconnect
        } else if (message.type === 'input_audio_buffer.speech_started') {
          // Reset audio tracking for new speech segment
          session.hasUncommittedAudio = true; // We're now receiving audio
          session.pendingCommit = false; // New speech cancels any pending commit
          
          // Always notify client that speech started - client will immediately stop any playing audio
          clientWs.send(JSON.stringify({
            type: 'speech_started'
          }));
          
          // Cancel active response if one is in progress
          if (session.hasActiveResponse) {
            console.log('🚫 User interrupted - cancelling AI response');
            
            // Send cancel command to OpenAI
            openaiWs.send(JSON.stringify({
              type: 'response.cancel'
            }));
            
            // Also send interrupted for backwards compatibility
            clientWs.send(JSON.stringify({
              type: 'interrupted'
            }));
          } else {
            console.log('🎤 User started speaking (no active response to cancel)');
          }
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
        } else if (message.type === 'response.output_audio.delta' || message.type === 'response.audio.delta') {
          try {
            if (clientWs.readyState === WebSocket.OPEN) {
              clientWs.send(JSON.stringify({
                type: 'audio',
                audio: message.delta
              }));
            } else {
              console.error(`❌ Cannot send audio - client WS not open (state: ${clientWs.readyState})`);
            }
          } catch (sendErr) {
            console.error(`❌ Error sending audio to client:`, sendErr);
          }
        } else if (message.type === 'response.done') {
          session.hasActiveResponse = false;
          session.responseEndTime = Date.now();
          console.log('✅ Response completed - clearing active flag, cooldown started');
        } else if (message.type === 'response.output_audio.done' || message.type === 'response.audio.done') {
          clientWs.send(JSON.stringify({
            type: 'speech_stopped'
          }));
        } else if (message.type === 'conversation.item.input_audio_transcription.completed') {
          clientWs.send(JSON.stringify({
            type: 'transcript_user',
            text: message.transcript
          }));
        } else if (message.type === 'response.output_audio_transcript.delta' || message.type === 'response.audio_transcript.delta') {
          clientWs.send(JSON.stringify({
            type: 'transcript_assistant',
            text: message.delta
          }));
        } else if (message.type === 'response.function_call_arguments.done') {
          console.log(`🔧 Function call: ${message.name}`);
          const args = JSON.parse(message.arguments);
          
          if (message.name === 'load_tools') {
            const requestedGroups: string[] = args.groups || [];
            console.log(`🔄 load_tools called with groups: [${requestedGroups.join(', ')}]`);
            const loaded = injectToolGroups(session, requestedGroups);
            
            const result = loaded.length > 0
              ? { success: true, loaded_groups: loaded, message: `Loaded ${loaded.length} tool group(s): ${loaded.join(', ')}. You can now use the tools from these groups.` }
              : { success: true, message: 'Requested tool groups were already loaded.' };
            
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
          } else {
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
          
          console.error('❌ OpenAI error:', JSON.stringify(message.error, null, 2));
          
          // While a transparent reconnect is in progress, suppress error messages to the client
          // to avoid confusing the user with transient errors that will be recovered
          if (session.isReconnecting) {
            console.log(`🔄 Suppressing OpenAI error (${errorCode}) during reconnect — will recover`);
            return;
          }
          
          const isRecoverableError = [
            'server_error',
            'rate_limit_exceeded', 
            'timeout',
          ].includes(errorCode);
          
          if (isRecoverableError) {
            console.log(`🔄 Recoverable OpenAI error (${errorCode}), keeping session alive`);
            clientWs.send(JSON.stringify({
              type: 'diagnostic',
              message: `Temporary AI error: ${errorMessage}. Session continuing...`
            }));
          } else {
            clientWs.send(JSON.stringify({
              type: 'error',
              error: errorMessage
            }));
          }
        } else if (message.type === 'response.content_part.added' ||
                   message.type === 'response.content_part.done' ||
                   message.type === 'response.output_audio_transcript.done' ||
                   message.type === 'response.audio_transcript.done' ||
                   message.type === 'rate_limits.updated' ||
                   message.type === 'response.text.delta' ||
                   message.type === 'response.text.done') {
          // Known events that don't need special handling - silently ignore
        } else if (message.type && !message.type.includes('.delta') && 
                   message.type !== 'response.output_audio.delta' && 
                   message.type !== 'response.audio.delta' &&
                   message.type !== 'session.created' && 
                   message.type !== 'session.updated' &&
                   message.type !== 'response.created' &&
                   message.type !== 'response.done' &&
                   message.type !== 'response.cancelled' &&
                   message.type !== 'response.output_item.added' &&
                   message.type !== 'response.output_item.done' &&
                   message.type !== 'input_audio_buffer.speech_started' &&
                   message.type !== 'input_audio_buffer.speech_stopped' &&
                   message.type !== 'input_audio_buffer.committed' &&
                   message.type !== 'conversation.item.created' &&
                   message.type !== 'conversation.item.added' &&
                   message.type !== 'conversation.item.done' &&
                   message.type !== 'conversation.item.input_audio_transcription.completed' &&
                   message.type !== 'response.function_call_arguments.done' &&
                   message.type !== 'response.output_audio.done' &&
                   message.type !== 'response.audio.done') {
          console.log(`⚠️ Unhandled OpenAI event type: ${message.type}`, JSON.stringify(message).substring(0, 200));
        }
      } catch (error) {
        console.error('Error processing OpenAI message:', error);
      }
    });
    
    openaiWs.on('error', (error) => {
      console.error('OpenAI WebSocket error:', error);
      // Suppress client-facing errors during transparent reconnect to avoid UX conflicts
      if (session.isReconnecting) {
        console.log('🔄 Suppressing WS-level OpenAI error during reconnect — will recover');
        return;
      }
      clientWs.send(JSON.stringify({
        type: 'error',
        error: 'Connection to AI service failed'
      }));
    });
    
    openaiWs.on('close', (code, reason) => {
      console.log(`OpenAI WebSocket closed (code: ${code}, reason: ${reason || 'none'})`);
      // Clear session update timeout on close
      if (sessionUpdateTimeout) {
        clearTimeout(sessionUpdateTimeout);
        sessionUpdateTimeout = null;
      }
      
      // Intentional-close check FIRST — always clear the flag regardless of which socket it belongs to.
      // This MUST run before the stale-socket guard so the flag doesn't leak onto the next connection.
      if (session.openaiCloseIsIntentional) {
        session.openaiCloseIsIntentional = false;
        console.log('🔄 OpenAI WS closed intentionally — skipping reconnect logic');
        return;
      }
      
      // Stale-socket guard: if a newer connection is already active, ignore this close event.
      // This only fires for OLD sockets whose close was NOT flagged intentional (shouldn't happen, but defensive).
      if (openaiWs !== session.openaiWs) {
        console.log('🔄 Stale OpenAI WS closed — ignoring (newer connection already active)');
        return;
      }
      
      // Don't double-handle if we're already in a reconnect cycle
      if (session.isReconnecting) {
        console.log('🔄 OpenAI WS closed during reconnect cycle — ignoring');
        return;
      }
      
      // Any close we didn't initiate is treated as an OpenAI-side drop (session timeout, network, etc.)
      // Reconnect transparently if the client is still connected
      if (clientWs.readyState === WebSocket.OPEN) {
        console.log(`🔄 OpenAI session dropped unexpectedly (code: ${code}) — transparent reconnect in 500ms`);
        session.isReconnecting = true;
        session.hasActiveResponse = false;
        
        // Guard: if reconnect setup itself fails (new WS never gets session.updated),
        // release the isReconnecting lock after 15 s and close the client gracefully
        if (session.reconnectGuardTimeout) {
          clearTimeout(session.reconnectGuardTimeout);
        }
        session.reconnectGuardTimeout = setTimeout(() => {
          if (session.isReconnecting) {
            console.error('❌ Reconnect guard timeout — new OpenAI session never confirmed, closing client');
            session.isReconnecting = false;
            session.reconnectGuardTimeout = null;
            if (clientWs.readyState === WebSocket.OPEN) {
              try {
                clientWs.send(JSON.stringify({ type: 'error', error: 'Session could not be restored. Please try again.' }));
                clientWs.close();
              } catch (_) {}
            }
          }
        }, 15000);
        
        try {
          clientWs.send(JSON.stringify({ type: 'reconnecting' }));
        } catch (_) {}
        
        setTimeout(() => {
          if (session.isReconnecting && clientWs.readyState === WebSocket.OPEN) {
            console.log('🔄 Executing transparent reconnect to OpenAI...');
            setupOpenAIConnection(true);
          } else {
            console.log('🔄 Reconnect cancelled — client disconnected during wait');
            session.isReconnecting = false;
            if (session.reconnectGuardTimeout) {
              clearTimeout(session.reconnectGuardTimeout);
              session.reconnectGuardTimeout = null;
            }
          }
        }, 500);
      } else {
        // Client is already gone — nothing left to do
        console.log('🔄 OpenAI WS closed and client already gone — cleaning up');
      }
    });
    }; // end setupOpenAIConnection
    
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
        
        // Handle client-side interrupt (user spoke over AI)
        if (message.type === 'interrupt') {
          console.log('🚫 Client interrupt received - cancelling AI response');
          if (session.hasActiveResponse && session.openaiWs?.readyState === WebSocket.OPEN) {
            session.openaiWs.send(JSON.stringify({ type: 'response.cancel' }));
          }
          session.hasActiveResponse = false;
          session.interruptTime = Date.now();
          return; // Don't forward interrupt to OpenAI
        }
        
        if (message.type === 'input_audio_buffer.append') {
          const now = Date.now();
          const timeSinceResponseEnd = session.responseEndTime > 0 ? (now - session.responseEndTime) : Infinity;
          if (timeSinceResponseEnd < SERVER_POST_RESPONSE_COOLDOWN_MS) {
            return;
          }
          const timeSinceInterrupt = session.interruptTime > 0 ? (now - session.interruptTime) : Infinity;
          if (timeSinceInterrupt < SERVER_POST_INTERRUPT_COOLDOWN_MS) {
            return;
          }
          
          session.hasUncommittedAudio = true;
          session.lastAudioTime = now;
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
              
              if (session.openaiWs?.readyState === WebSocket.OPEN) {
                session.openaiWs.send(JSON.stringify({
                  type: 'input_audio_buffer.commit'
                }));
                
                session.openaiWs.send(JSON.stringify({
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
        
        if (session.openaiWs?.readyState === WebSocket.OPEN) {
          session.openaiWs.send(JSON.stringify(message));
          if (message.type !== 'input_audio_buffer.append') {
            console.log(`📤 Forwarded to OpenAI: ${message.type}`);
          }
        } else {
          console.error(`❌ Cannot forward to OpenAI - WS not open (state: ${session.openaiWs?.readyState})`);
        }
      } catch (error) {
        console.error('Error processing client message:', error);
      }
    });
    
    clientWs.on('close', (code, reason) => {
      const sessionDuration = Math.floor((Date.now() - session.sessionStartTime) / 1000);
      console.log(`🔌 Voice WebSocket disconnected for user ${userId} (code: ${code}, reason: ${reason?.toString() || 'none'}, duration: ${sessionDuration}s)`);
      
      // Cancel any pending transparent reconnect — client is gone
      session.isReconnecting = false;
      if (session.reconnectGuardTimeout) {
        clearTimeout(session.reconnectGuardTimeout);
        session.reconnectGuardTimeout = null;
      }
      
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
      
      if (session.openaiWs?.readyState === WebSocket.OPEN) {
        session.openaiCloseIsIntentional = true;
        session.openaiWs.close();
      }
      activeSessions.delete(sessionId);
    });
    
    clientWs.on('error', (error) => {
      const sessionDuration = Math.floor((Date.now() - session.sessionStartTime) / 1000);
      console.error(`Client WebSocket error (session duration: ${sessionDuration}s):`, error);
      
      // Cancel any pending reconnect
      session.isReconnecting = false;
      if (session.reconnectGuardTimeout) {
        clearTimeout(session.reconnectGuardTimeout);
        session.reconnectGuardTimeout = null;
      }
      
      // Clean up heartbeat interval
      if (session.heartbeatInterval) {
        clearInterval(session.heartbeatInterval);
        session.heartbeatInterval = null;
      }
      
      if (session.openaiWs?.readyState === WebSocket.OPEN) {
        session.openaiCloseIsIntentional = true;
        session.openaiWs.close();
      }
    });
    
    // Kick off the initial OpenAI connection
    setupOpenAIConnection(false);
    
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
