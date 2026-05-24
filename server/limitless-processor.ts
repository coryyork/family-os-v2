import cron from 'node-cron';
import OpenAI from 'openai';
import { storage } from './storage';
import { webSocketBroadcaster } from './websocket-broadcaster';
import type { User } from '@shared/schema';

const TRIGGER_WORD = 'ZERO';
const POLL_INTERVAL_MINUTES = 5;

let isProcessing = false;

interface LimitlessLifelog {
  id: string;
  title: string;
  markdown?: string;
  startTime: string;
  endTime: string;
  contents?: Array<{
    type: string;
    content?: string;
    speakerName?: string;
    speakerIdentifier?: string;
    startTime?: string;
    endTime?: string;
    startOffsetMs?: number;
    endOffsetMs?: number;
  }>;
}

interface ProcessedItem {
  type: 'todo' | 'issue';
  id: string;
  title: string;
}

function extractTranscriptText(contents: LimitlessLifelog['contents']): string {
  if (!contents || contents.length === 0) return '';
  
  return contents
    .filter(item => item.type === 'transcript' || item.type === 'blockquote')
    .map(item => item.content || '')
    .join(' ')
    .trim();
}

function findTriggerAndExtractContext(transcript: string): string | null {
  const triggerIndex = transcript.toUpperCase().indexOf(TRIGGER_WORD);
  if (triggerIndex === -1) return null;
  
  const afterTrigger = transcript.substring(triggerIndex + TRIGGER_WORD.length).trim();
  
  const sentenceEnd = afterTrigger.search(/[.!?]\s|[.!?]$/);
  let relevantText = sentenceEnd > 0 
    ? afterTrigger.substring(0, sentenceEnd + 1) 
    : afterTrigger.substring(0, 500);
  
  const words = relevantText.split(/\s+/);
  if (words.length > 50) {
    relevantText = words.slice(0, 50).join(' ') + '...';
  }
  
  return relevantText.trim();
}

async function classifyAndExtractDetails(
  text: string
): Promise<{ type: 'todo' | 'issue'; title: string; description: string; priority?: string } | null> {
  if (!process.env.OPENAI_API_KEY) {
    console.error('❌ OPENAI_API_KEY not configured for Limitless processor');
    return null;
  }

  const openai = new OpenAI({ apiKey: process.env.OPENAI_API_KEY });

  const systemPrompt = `You are an AI assistant that helps classify spoken commands into actionable items for a team management system.

Analyze the text that follows the trigger word "ZERO" and determine:
1. Whether this is a TODO (a task to be completed) or an ISSUE (a problem/bug to be tracked and resolved)
2. Extract a clear, concise title (max 100 characters)
3. Extract a brief description if additional context is available

Guidelines:
- TODOs are actionable tasks: "remind me to...", "I need to...", "schedule...", "create...", "add...", "send...", "call...", "follow up with..."
- ISSUEs are problems/bugs: "there's a bug...", "problem with...", "something is broken...", "issue with...", "error in...", "fix the..."
- If unclear, default to TODO
- Keep titles action-oriented and specific

Respond in JSON format:
{
  "type": "todo" or "issue",
  "title": "Clear, concise title",
  "description": "Brief description or context",
  "priority": "3" (1=lowest, 5=highest, default to 3 for medium)
}`;

  try {
    const completion = await openai.chat.completions.create({
      model: 'gpt-4o-mini',
      messages: [
        { role: 'system', content: systemPrompt },
        { role: 'user', content: `Text after trigger word: "${text}"` }
      ],
      temperature: 0.3,
      max_tokens: 300,
      response_format: { type: 'json_object' }
    });

    const responseText = completion.choices[0]?.message?.content;
    if (!responseText) return null;

    const parsed = JSON.parse(responseText);

    return {
      type: parsed.type === 'issue' ? 'issue' : 'todo',
      title: String(parsed.title || text.substring(0, 100)).substring(0, 100),
      description: String(parsed.description || '').substring(0, 500),
      priority: String(parsed.priority || '3')
    };
  } catch (error) {
    console.error('❌ Error classifying text with AI:', error);
    return null;
  }
}

async function createTodoFromTranscript(
  userId: string,
  companyId: string,
  teamId: string,
  title: string,
  description: string,
  lifelogId: string
): Promise<ProcessedItem | null> {
  try {
    const todo = await storage.createTodo({
      title,
      description: description || `Created from Limitless transcript`,
      teamId,
      assigneeId: userId,
      createdBy: userId,
      status: 'not_started',
      priority: '3',
      limitlessLifelogId: lifelogId
    });

    await storage.createTodoActivity({
      todoId: todo.id,
      userId,
      action: 'created',
      changes: JSON.stringify({ created: true, source: 'limitless_voice' })
    });

    await storage.createTeamActivity({
      teamId,
      userId,
      action: 'created_todo',
      entityType: 'todo',
      entityId: todo.id,
      entityTitle: title,
      details: 'Created via Limitless voice command'
    });

    webSocketBroadcaster.broadcastCacheInvalidation(companyId, [
      `/api/users/${userId}/todos`,
      `/api/teams/${teamId}/todos`,
      `/api/dashboard/team-todos`,
      `/api/dashboard/stats`
    ], {
      action: 'create',
      entityType: 'todo',
      entityId: todo.id,
      userId
    });

    console.log(`✅ Created todo "${title}" from Limitless transcript`);
    return { type: 'todo', id: todo.id, title };
  } catch (error) {
    console.error('❌ Error creating todo from Limitless:', error);
    return null;
  }
}

async function createIssueFromTranscript(
  userId: string,
  companyId: string,
  teamId: string,
  title: string,
  description: string,
  priority: string
): Promise<ProcessedItem | null> {
  try {
    const issue = await storage.createIssue({
      title,
      description: description || `Created from Limitless transcript`,
      teamId,
      reporterId: userId,
      priority: priority || '3',
      status: 'open',
      issueType: 'short_term'
    });

    try {
      await storage.addIssueRaciAssignment(issue.id, userId, 'informed');
    } catch (raciError) {
      console.error('Failed to auto-add issue creator as Informed:', raciError);
    }

    await storage.createTeamActivity({
      teamId,
      userId,
      action: 'created_issue',
      entityType: 'issue',
      entityId: issue.id,
      entityTitle: title,
      details: 'Created via Limitless voice command'
    });

    webSocketBroadcaster.broadcastCacheInvalidation(companyId, [
      `/api/issues`,
      `/api/teams/${teamId}/issues`,
      `/api/dashboard/stats`
    ], {
      action: 'create',
      entityType: 'issue',
      entityId: issue.id,
      userId
    });

    try {
      const { notifyTeamOnIssueCreated } = await import('./issue-notifications');
      const creator = await storage.getUser(userId);
      await notifyTeamOnIssueCreated(issue, {
        id: userId,
        name: (creator as any)?.name,
        username: (creator as any)?.username,
        companyId,
      });
    } catch (notifyError) {
      console.error('Failed to notify team on Limitless issue creation:', notifyError);
    }

    console.log(`✅ Created issue "${title}" from Limitless transcript`);
    return { type: 'issue', id: issue.id, title };
  } catch (error) {
    console.error('❌ Error creating issue from Limitless:', error);
    return null;
  }
}

async function createNotificationForProcessedItem(
  userId: string,
  item: ProcessedItem,
  companyId?: string | null
): Promise<void> {
  try {
    const notificationType = item.type === 'todo' ? 'ai_created_todo' : 'ai_created_issue';
    const entityLabel = item.type === 'todo' ? 'Task' : 'Issue';
    
    await storage.createNotification({
      userId,
      type: notificationType,
      title: `${entityLabel} created by AI Assistant`,
      message: `AI Assistant created a new ${item.type}: "${item.title}"`,
      relatedEntityId: item.id,
      relatedEntityType: item.type,
      read: false,
      companyId: companyId ?? null,
    });

    console.log(`🔔 Created notification for ${item.type} "${item.title}"`);
  } catch (error) {
    console.error('❌ Error creating notification:', error);
  }
}

async function fetchAndProcessUserTranscripts(user: User): Promise<void> {
  if (!user.limitlessApiKey || !user.companyId) return;

  try {
    const today = new Date().toISOString().split('T')[0];
    const lastProcessedAt = user.limitlessLastProcessedAt ? new Date(user.limitlessLastProcessedAt) : null;
    
    const response = await fetch(
      `https://api.limitless.ai/v1/lifelogs?date=${today}&limit=10`,
      {
        headers: {
          'X-API-Key': user.limitlessApiKey
        }
      }
    );

    if (!response.ok) {
      console.error(`❌ Failed to fetch Limitless lifelogs for user ${user.id}: ${response.status}`);
      return;
    }

    const data = await response.json();
    const lifelogs: LimitlessLifelog[] = data.data?.lifelogs || [];

    if (lifelogs.length === 0) return;

    let latestProcessedTime: Date | null = lastProcessedAt;
    
    for (const lifelog of lifelogs) {
      const lifelogStartTime = new Date(lifelog.startTime);
      
      if (lastProcessedAt && lifelogStartTime <= lastProcessedAt) {
        continue;
      }

      const detailResponse = await fetch(
        `https://api.limitless.ai/v1/lifelogs/${lifelog.id}`,
        {
          headers: {
            'X-API-Key': user.limitlessApiKey!
          }
        }
      );

      if (!detailResponse.ok) {
        console.error(`❌ Failed to fetch lifelog detail ${lifelog.id}`);
        continue;
      }

      const detailData = await detailResponse.json();
      const detailedLog: LimitlessLifelog = detailData.data?.lifelog;
      
      if (!detailedLog) continue;

      const transcript = extractTranscriptText(detailedLog.contents);
      
      if (!transcript) {
        if (!latestProcessedTime || lifelogStartTime > latestProcessedTime) {
          latestProcessedTime = lifelogStartTime;
        }
        continue;
      }

      const contextAfterTrigger = findTriggerAndExtractContext(transcript);
      
      if (!contextAfterTrigger) {
        if (!latestProcessedTime || lifelogStartTime > latestProcessedTime) {
          latestProcessedTime = lifelogStartTime;
        }
        continue;
      }

      console.log(`🎯 Found ZERO trigger in lifelog ${lifelog.id} for user ${user.id}`);
      console.log(`📝 Context: "${contextAfterTrigger}"`);

      // Use the user's configured team, or fall back to their first team
      let teamId = user.limitlessTeamId;
      
      if (!teamId) {
        const userTeams = await storage.getUserTeams(user.id, user.companyId);
        if (userTeams.length === 0) {
          console.error(`❌ No teams found for user ${user.id}`);
          if (!latestProcessedTime || lifelogStartTime > latestProcessedTime) {
            latestProcessedTime = lifelogStartTime;
          }
          continue;
        }
        teamId = userTeams[0].id;
        console.log(`ℹ️ No Limitless team configured, using first team: ${userTeams[0].name}`);
      }

      const classification = await classifyAndExtractDetails(contextAfterTrigger);

      if (!classification) {
        console.error(`❌ Failed to classify text for user ${user.id}`);
        if (!latestProcessedTime || lifelogStartTime > latestProcessedTime) {
          latestProcessedTime = lifelogStartTime;
        }
        continue;
      }

      console.log(`🏷️ Classified as ${classification.type}: "${classification.title}" → Team: ${teamId}`);

      let processedItem: ProcessedItem | null = null;

      if (classification.type === 'todo') {
        processedItem = await createTodoFromTranscript(
          user.id,
          user.companyId,
          teamId,
          classification.title,
          classification.description,
          lifelog.id
        );
      } else {
        processedItem = await createIssueFromTranscript(
          user.id,
          user.companyId,
          teamId,
          classification.title,
          classification.description,
          classification.priority || '3'
        );
      }

      if (processedItem) {
        await createNotificationForProcessedItem(user.id, processedItem, user.companyId);
      }

      if (!latestProcessedTime || lifelogStartTime > latestProcessedTime) {
        latestProcessedTime = lifelogStartTime;
      }
    }

    if (latestProcessedTime && (!lastProcessedAt || latestProcessedTime > lastProcessedAt)) {
      await storage.updateUserLimitlessLastProcessed(user.id, latestProcessedTime);
      console.log(`📝 Updated last processed timestamp for user ${user.id}: ${latestProcessedTime.toISOString()}`);
    }

  } catch (error) {
    console.error(`❌ Error processing Limitless transcripts for user ${user.id}:`, error);
  }
}

async function processAllUsersWithLimitless(): Promise<void> {
  if (isProcessing) {
    console.log('⏳ Limitless processor already running, skipping this cycle');
    return;
  }

  isProcessing = true;
  console.log('🔄 Running Limitless transcript processor...');
  
  try {
    const usersWithLimitless = await storage.getUsersWithLimitlessApiKey();
    
    if (usersWithLimitless.length === 0) {
      console.log('ℹ️ No users with Limitless API keys configured');
      return;
    }

    console.log(`📡 Processing ${usersWithLimitless.length} users with Limitless integration`);

    for (const user of usersWithLimitless) {
      await fetchAndProcessUserTranscripts(user);
    }

    console.log('✅ Limitless transcript processing complete');
  } catch (error) {
    console.error('❌ Error in Limitless processor:', error);
  } finally {
    isProcessing = false;
  }
}

export function initLimitlessProcessor(): void {
  console.log('📅 Limitless transcript processor initialized');
  
  cron.schedule(`*/${POLL_INTERVAL_MINUTES} * * * *`, async () => {
    await processAllUsersWithLimitless();
  });
  
  console.log(`🚀 Limitless processor started - will run every ${POLL_INTERVAL_MINUTES} minutes`);
}

export async function runLimitlessProcessorOnce(): Promise<void> {
  await processAllUsersWithLimitless();
}
