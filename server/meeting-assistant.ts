import { db } from "./db";
import { liveMeetingSessions, liveTranscriptSegments, aiMeetingSuggestions, rooms, users, teams } from "@shared/schema";
import { eq, and, desc, inArray } from "drizzle-orm";
import OpenAI from "openai";
import { webSocketBroadcaster } from "./websocket-broadcaster";

const openai = new OpenAI({
  apiKey: process.env.OPENAI_API_KEY,
});

interface AISuggestion {
  type: 'todo' | 'issue' | 'insight' | 'follow_up' | 'decision';
  title: string;
  description?: string;
  suggestedAssigneeName?: string;
  priority?: string;
  dueDate?: string;
  confidence: number;
}

interface TranscriptMessage {
  userId?: string;
  userName: string;
  text: string;
  timestamp: number;
  confidence?: number;
  isFinal: boolean;
  segmentId?: string;
}

interface ParticipantJoinedEvent {
  sessionId: string;
  participantId: string;
  userId?: string;
  userName: string;
}

interface MeetingAssistantConfig {
  enableAI: boolean;
  autoSuggestTodos: boolean;
  autoSuggestIssues: boolean;
  suggestFollowUps: boolean;
}

class MeetingAssistantService {
  private activeSessions: Map<string, {
    sessionId: string;
    roomId: string;
    dailyRoomName: string;
    participants: Map<string, { userId?: string; userName: string }>;
    transcriptBuffer: TranscriptMessage[];
    config: MeetingAssistantConfig;
    lastProcessedAt: number;
  }> = new Map();

  private readonly PROCESS_INTERVAL_MS = 15000;

  async startSession(dailyRoomName: string): Promise<string> {
    const [room] = await db
      .select()
      .from(rooms)
      .where(eq(rooms.dailyRoomName, dailyRoomName))
      .limit(1);

    if (!room) {
      console.error(`❌ Room not found for Daily room name: ${dailyRoomName}`);
      throw new Error(`Room not found: ${dailyRoomName}`);
    }

    const existing = await db
      .select()
      .from(liveMeetingSessions)
      .where(and(
        eq(liveMeetingSessions.dailyRoomName, dailyRoomName),
        eq(liveMeetingSessions.isActive, true)
      ))
      .limit(1);

    if (existing.length > 0) {
      console.log(`📍 Reusing existing session for room ${dailyRoomName}: ${existing[0].id}`);
      return existing[0].id;
    }

    const [session] = await db
      .insert(liveMeetingSessions)
      .values({
        roomId: room.id,
        dailyRoomName: dailyRoomName,
        isActive: true,
        aiAssistantEnabled: false,
        participantIds: [],
      })
      .returning();

    console.log(`🎬 Started new meeting session: ${session.id} for room ${dailyRoomName}`);

    this.activeSessions.set(session.id, {
      sessionId: session.id,
      roomId: room.id,
      dailyRoomName: dailyRoomName,
      participants: new Map(),
      transcriptBuffer: [],
      config: {
        enableAI: false,
        autoSuggestTodos: true,
        autoSuggestIssues: true,
        suggestFollowUps: true,
      },
      lastProcessedAt: Date.now(),
    });

    return session.id;
  }

  async endSession(sessionIdOrRoomName: string): Promise<void> {
    let sessionId = sessionIdOrRoomName;
    
    if (!this.activeSessions.has(sessionIdOrRoomName)) {
      const [session] = await db
        .select()
        .from(liveMeetingSessions)
        .where(and(
          eq(liveMeetingSessions.dailyRoomName, sessionIdOrRoomName),
          eq(liveMeetingSessions.isActive, true)
        ))
        .limit(1);
      
      if (session) {
        sessionId = session.id;
      } else {
        console.log(`⚠️ No active session found for: ${sessionIdOrRoomName}`);
        return;
      }
    }

    await db
      .update(liveMeetingSessions)
      .set({
        isActive: false,
        endedAt: new Date(),
      })
      .where(eq(liveMeetingSessions.id, sessionId));

    this.activeSessions.delete(sessionId);
    console.log(`🔚 Ended meeting session: ${sessionId}`);
  }

  async addParticipant(event: ParticipantJoinedEvent): Promise<void> {
    const sessionData = this.activeSessions.get(event.sessionId);
    if (!sessionData) {
      console.warn(`⚠️ No active session found for participant join: ${event.sessionId}`);
      return;
    }

    sessionData.participants.set(event.participantId, {
      userId: event.userId,
      userName: event.userName,
    });

    if (event.userId) {
      const currentParticipants = await db
        .select()
        .from(liveMeetingSessions)
        .where(eq(liveMeetingSessions.id, event.sessionId))
        .limit(1);

      const existingIds = currentParticipants[0]?.participantIds || [];
      if (!existingIds.includes(event.userId)) {
        await db
          .update(liveMeetingSessions)
          .set({
            participantIds: [...existingIds, event.userId],
          })
          .where(eq(liveMeetingSessions.id, event.sessionId));
      }
    }

    console.log(`👤 Participant joined session ${event.sessionId}: ${event.userName} (${event.userId || 'anonymous'})`);
  }

  async removeParticipant(sessionId: string, participantId: string): Promise<void> {
    const sessionData = this.activeSessions.get(sessionId);
    if (sessionData) {
      sessionData.participants.delete(participantId);
      console.log(`👤 Participant left session ${sessionId}: ${participantId}`);
    }
  }

  async processTranscriptMessage(sessionId: string, message: TranscriptMessage): Promise<void> {
    const sessionData = this.activeSessions.get(sessionId);
    
    if (!sessionData) {
      console.warn(`⚠️ No active session found for transcript: ${sessionId}`);
      return;
    }

    if (message.isFinal) {
      const [segment] = await db
        .insert(liveTranscriptSegments)
        .values({
          sessionId: sessionId,
          speakerId: message.userId || null,
          speakerName: message.userName,
          text: message.text,
          startTime: message.timestamp,
          confidence: message.confidence || null,
          processedByAi: false,
        })
        .returning();

      sessionData.transcriptBuffer.push({
        ...message,
        segmentId: segment.id,
      });

      console.log(`📝 Transcript segment saved: [${message.userName}] ${message.text.substring(0, 50)}...`);

      if (sessionData.config.enableAI && 
          Date.now() - sessionData.lastProcessedAt > this.PROCESS_INTERVAL_MS) {
        await this.processBufferWithAI(sessionId);
      }
    }
  }

  async enableAIAssistant(sessionId: string, enable: boolean): Promise<void> {
    const sessionData = this.activeSessions.get(sessionId);
    if (sessionData) {
      sessionData.config.enableAI = enable;
    }

    await db
      .update(liveMeetingSessions)
      .set({ aiAssistantEnabled: enable })
      .where(eq(liveMeetingSessions.id, sessionId));

    console.log(`🤖 AI Assistant ${enable ? 'enabled' : 'disabled'} for session ${sessionId}`);
  }

  private async processBufferWithAI(sessionId: string): Promise<void> {
    const sessionData = this.activeSessions.get(sessionId);
    if (!sessionData || sessionData.transcriptBuffer.length === 0) {
      return;
    }

    sessionData.lastProcessedAt = Date.now();
    
    const segmentsToProcess = [...sessionData.transcriptBuffer];
    
    const transcriptText = segmentsToProcess
      .map(m => `${m.userName}: ${m.text}`)
      .join('\n');

    const participantNames = Array.from(sessionData.participants.values()).map(p => p.userName);

    console.log(`🧠 Processing ${segmentsToProcess.length} transcript segments with AI...`);

    const segmentIds = segmentsToProcess
      .map(s => s.segmentId)
      .filter((id): id is string => id !== undefined);

    if (segmentIds.length === 0) {
      console.log('📝 No segment IDs found in buffer');
      return;
    }

    try {
      const systemPrompt = `You are a meeting assistant AI named Zero. You analyze meeting transcripts in real-time and identify:
1. Action items (todos) - tasks that need to be done
2. Issues - problems or blockers that need attention
3. Decisions - important decisions made during the meeting
4. Follow-ups - items that need follow-up discussion

When you identify items, extract:
- A clear, concise title
- A brief description if relevant
- Who it might be assigned to (if mentioned or implied)
- Priority level (high, medium, low) if discernible
- Due date if mentioned

Participants in this meeting: ${participantNames.join(', ') || 'Unknown'}

Respond with a JSON object with a "suggestions" key containing an array. Each suggestion should have:
{
  "type": "todo" | "issue" | "decision" | "follow_up",
  "title": "concise title",
  "description": "optional description",
  "suggestedAssigneeName": "name if applicable",
  "priority": "high" | "medium" | "low",
  "confidence": 0.0-1.0
}

Only include items you're confident about (confidence > 0.6). If nothing actionable is found, return {"suggestions": []}.`;

      const response = await openai.chat.completions.create({
        model: "gpt-4o-mini",
        messages: [
          { role: "system", content: systemPrompt },
          { role: "user", content: `Analyze this meeting transcript segment and identify any action items, issues, decisions, or follow-ups:\n\n${transcriptText}` }
        ],
        temperature: 0.3,
        response_format: { type: "json_object" },
      });

      const content = response.choices[0]?.message?.content;
      if (!content) {
        console.log('⚠️ No AI response content');
        return;
      }

      let suggestions: AISuggestion[];
      try {
        const parsed = JSON.parse(content);
        suggestions = Array.isArray(parsed) ? parsed : parsed.suggestions || [];
      } catch (e) {
        console.error('Failed to parse AI response:', e);
        return;
      }

      const filteredSuggestions = suggestions.filter(s => s.confidence >= 0.6);

      if (filteredSuggestions.length > 0) {
        console.log(`💡 AI identified ${filteredSuggestions.length} suggestions`);

        const companyId = await this.getCompanyIdForRoom(sessionData.dailyRoomName);

        for (const suggestion of filteredSuggestions) {
          const [inserted] = await db
            .insert(aiMeetingSuggestions)
            .values({
              sessionId: sessionId,
              type: suggestion.type,
              title: suggestion.title,
              description: suggestion.description || null,
              suggestedAssigneeName: suggestion.suggestedAssigneeName || null,
              priority: suggestion.priority || null,
              confidence: suggestion.confidence,
              sourceSegmentIds: segmentIds,
            })
            .returning();

          console.log(`✨ Created suggestion: [${suggestion.type}] ${suggestion.title}`);

          this.broadcastSuggestion(sessionId, inserted, companyId);
        }
      }

      await db
        .update(liveTranscriptSegments)
        .set({ processedByAi: true })
        .where(inArray(liveTranscriptSegments.id, segmentIds));

      sessionData.transcriptBuffer = sessionData.transcriptBuffer.filter(
        m => !segmentIds.includes(m.segmentId || '')
      );

      console.log(`✅ Successfully processed ${segmentIds.length} segments`);
    } catch (error) {
      console.error('Error processing transcript with AI:', error);
    }
  }

  private async getCompanyIdForRoom(dailyRoomName: string): Promise<string | null> {
    const [room] = await db
      .select()
      .from(rooms)
      .where(eq(rooms.dailyRoomName, dailyRoomName))
      .limit(1);
    
    if (!room?.teamId) return null;

    const [team] = await db
      .select()
      .from(teams)
      .where(eq(teams.id, room.teamId))
      .limit(1);

    return team?.companyId || null;
  }

  private broadcastSuggestion(sessionId: string, suggestion: any, companyId: string | null): void {
    console.log(`📡 Broadcasting suggestion to session ${sessionId}: ${suggestion.title}`);
    
    if (companyId) {
      webSocketBroadcaster.broadcastCacheInvalidation(companyId, [
        `/api/meeting-sessions/${sessionId}/suggestions`,
      ], {
        action: 'meeting_suggestion_created',
        entityType: 'ai_meeting_suggestion',
        entityId: suggestion.id,
      });
    }
  }

  async getSessionSuggestions(sessionId: string): Promise<any[]> {
    const suggestions = await db
      .select()
      .from(aiMeetingSuggestions)
      .where(eq(aiMeetingSuggestions.sessionId, sessionId))
      .orderBy(desc(aiMeetingSuggestions.createdAt));

    return suggestions;
  }

  async updateSuggestionStatus(
    suggestionId: string, 
    status: 'accepted' | 'rejected' | 'modified',
    userId: string,
    createdItemId?: string
  ): Promise<void> {
    const updateData: any = {
      status: status,
      respondedAt: new Date(),
      respondedByUserId: userId,
    };

    if (createdItemId) {
      const [suggestion] = await db
        .select()
        .from(aiMeetingSuggestions)
        .where(eq(aiMeetingSuggestions.id, suggestionId))
        .limit(1);

      if (suggestion?.type === 'todo') {
        updateData.createdTodoId = createdItemId;
      } else if (suggestion?.type === 'issue') {
        updateData.createdIssueId = createdItemId;
      }
    }

    await db
      .update(aiMeetingSuggestions)
      .set(updateData)
      .where(eq(aiMeetingSuggestions.id, suggestionId));

    console.log(`✅ Suggestion ${suggestionId} marked as ${status}`);
  }

  getActiveSession(sessionId: string) {
    return this.activeSessions.get(sessionId);
  }

  async getSessionByRoomName(dailyRoomName: string) {
    const [session] = await db
      .select()
      .from(liveMeetingSessions)
      .where(and(
        eq(liveMeetingSessions.dailyRoomName, dailyRoomName),
        eq(liveMeetingSessions.isActive, true)
      ))
      .limit(1);

    return session;
  }
}

export const meetingAssistant = new MeetingAssistantService();

export function initMeetingAssistantWebhooks() {
  console.log('🎙️ Meeting Assistant service initialized');
}
