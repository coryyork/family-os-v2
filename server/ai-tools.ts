import { storage } from "./storage";
import { webSocketBroadcaster } from "./websocket-broadcaster";
import type { User, Team, Todo, Goal, Issue, Headline, TimeEntry } from "@shared/schema";
import { todos, goalMilestones, goalTodos, recordings, rooms, liveMeetingSessions, scorecardLineItems, issues as issuesTable, goalStrategies } from "@shared/schema";
import { db } from "./db";
import { eq, and, or, desc, gte, lte, inArray, isNull, sql } from "drizzle-orm";
import OpenAI from "openai";
import { toZonedTime, fromZonedTime } from 'date-fns-tz';
import { googleCalendarService } from './google-calendar-service';
import { getTeamGoalAnalytics, getGoalAnalysis, generateTeamGoalAISummary, generateGoalAIAnalysis } from './goal-analytics';
import { getIntegratorSnapshot, generateIntegratorReport } from './integrator-report';

function classifyGmailError(error: any): string {
  const msg = (error?.message || '').toLowerCase();
  const code = error?.code;

  if (msg.includes('no google calendar connection')) {
    return "Google account is not connected. Please go to Settings > Integrations to connect your Google account with Calendar and Gmail permissions.";
  }
  if (msg.includes('gmail api has not been used') || msg.includes('accessnotconfigured') || msg.includes('api_disabled') || (msg.includes('gmail') && msg.includes('disabled')) || msg.includes('has not been used in project') || msg.includes('it is disabled')) {
    return "The Gmail API is not enabled in your Google Cloud Console project. Please enable the Gmail API at console.cloud.google.com, then try again.";
  }
  if (msg.includes('invalid_grant') || msg.includes('invalid_credential') || (msg.includes('token') && (msg.includes('expired') || msg.includes('revoked')))) {
    return "Your Google login session has expired. Please disconnect and reconnect your Google account in Settings > Integrations.";
  }
  if (code === 401) {
    return "Your Google login session has expired. Please disconnect and reconnect your Google account in Settings > Integrations.";
  }
  if (code === 403 || msg.includes('insufficient') || msg.includes('scope') || msg.includes('forbidden')) {
    return "Gmail permissions not granted. Please disconnect and reconnect your Google account in Settings > Integrations to grant email access.";
  }
  if (msg.includes('not found') || msg.includes('notfound') || code === 404) {
    return "That email could not be found. It may have been deleted or moved. Try searching for it again using search_emails.";
  }
  return `Gmail error: ${error?.message || 'Unknown error'}. You may need to disconnect and reconnect your Google account in Settings > Integrations.`;
}

// Helper functions for numbered options
function formatTeamOptions(userTeams: any[]): string {
  return userTeams.map((t, index) => `${index + 1}. ${t.name}`).join('\n');
}

function promptTeamSelection(options: string, context: string = ""): string {
  return `Please select a team${context}:\n${options}\n\nWhich team would you like? (say the number)`;
}

function formatScopeOptions(): string {
  return `1. Private (only you)\n2. Team (team members only)\n3. Company (all users)`;
}

function promptScopeSelection(): string {
  return `Please select who can access this knowledge:\n${formatScopeOptions()}\n\nWhich scope would you like? (say the number)`;
}

// Helper function to parse date strings with timezone awareness
// Takes a date string from OpenAI (in user's local time) and converts it to UTC Date object for database storage
function parseDateWithTimezone(dateStr: string, userTimezone: string): Date | null {
  if (!dateStr) return null;
  
  console.log(`🕐 Parsing date "${dateStr}" in timezone ${userTimezone}`);
  
  // Strip timezone markers (Z or ±HH:MM) since OpenAI sends time in user's timezone
  dateStr = dateStr.replace(/Z$/, '').replace(/[+-]\d{2}:\d{2}$/, '');
  
  // Extract date/time components from the ISO string
  if (dateStr.includes('T')) {
    // Has time component - parse components from string directly
    // Match flexible formats: YYYY-MM-DDTHH:MM, YYYY-MM-DDTHH:MM:SS, YYYY-MM-DDTHH:MM:SS.sss
    const match = dateStr.match(/^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})(?::(\d{2}))?/);
    if (match) {
      const [, year, month, day, hours, minutes, seconds = '0'] = match;
      // Create a date string in user's timezone
      const localDateStr = `${year}-${month}-${day}T${hours}:${minutes}:${seconds}`;
      // Convert from user's timezone to UTC
      const utcDate = fromZonedTime(localDateStr, userTimezone);
      console.log(`✅ Converted "${localDateStr}" (${userTimezone}) -> ${utcDate.toISOString()} (UTC)`);
      return utcDate;
    } else {
      // Fallback: strip fractional seconds and parse
      const cleaned = dateStr.replace(/\.\d+$/, '');
      const utcDate = fromZonedTime(cleaned, userTimezone);
      console.log(`✅ Converted "${cleaned}" (${userTimezone}) -> ${utcDate.toISOString()} (UTC)`);
      return utcDate;
    }
  } else {
    // Date only - parse as midnight in user's timezone
    const match = dateStr.match(/^(\d{4})-(\d{2})-(\d{2})/);
    if (match) {
      const [, year, month, day] = match;
      const localDateStr = `${year}-${month}-${day}T00:00:00`;
      const utcDate = fromZonedTime(localDateStr, userTimezone);
      console.log(`✅ Converted "${localDateStr}" (${userTimezone}) -> ${utcDate.toISOString()} (UTC)`);
      return utcDate;
    } else {
      const utcDate = fromZonedTime(dateStr + 'T00:00:00', userTimezone);
      console.log(`✅ Converted "${dateStr}T00:00:00" (${userTimezone}) -> ${utcDate.toISOString()} (UTC)`);
      return utcDate;
    }
  }
}

// Helper function to parse relative date expressions for Limitless queries
// Returns { startDate, endDate } in YYYY-MM-DD format, or null if no date detected
function parseRelativeDateFromQuery(query: string, userTimezone: string): { startDate: string | null, endDate: string | null, cleanedQuery: string } {
  if (!query) return { startDate: null, endDate: null, cleanedQuery: query };
  
  const now = toZonedTime(new Date(), userTimezone);
  const lowerQuery = query.toLowerCase();
  
  // Helper to format date as YYYY-MM-DD
  const formatDate = (date: Date) => {
    const year = date.getFullYear();
    const month = String(date.getMonth() + 1).padStart(2, '0');
    const day = String(date.getDate()).padStart(2, '0');
    return `${year}-${month}-${day}`;
  };
  
  // Helper to get start of day
  const startOfDay = (date: Date) => {
    const d = new Date(date);
    d.setHours(0, 0, 0, 0);
    return d;
  };
  
  // Helper to get end of day
  const endOfDay = (date: Date) => {
    const d = new Date(date);
    d.setHours(23, 59, 59, 999);
    return d;
  };
  
  let startDate: string | null = null;
  let endDate: string | null = null;
  let cleanedQuery = query;
  
  // Check for "today"
  if (/\btoday\b/i.test(lowerQuery)) {
    startDate = formatDate(startOfDay(now));
    endDate = formatDate(endOfDay(now));
    cleanedQuery = cleanedQuery.replace(/\btoday\b/gi, '').trim();
  }
  // Check for "yesterday"
  else if (/\byesterday\b/i.test(lowerQuery)) {
    const yesterday = new Date(now);
    yesterday.setDate(yesterday.getDate() - 1);
    startDate = formatDate(startOfDay(yesterday));
    endDate = formatDate(endOfDay(yesterday));
    cleanedQuery = cleanedQuery.replace(/\byesterday\b/gi, '').trim();
  }
  // Check for "this week"
  else if (/\bthis week\b/i.test(lowerQuery)) {
    const startOfWeek = new Date(now);
    const day = startOfWeek.getDay();
    const diff = startOfWeek.getDate() - day + (day === 0 ? -6 : 1); // Monday
    startOfWeek.setDate(diff);
    startDate = formatDate(startOfDay(startOfWeek));
    endDate = formatDate(endOfDay(now));
    cleanedQuery = cleanedQuery.replace(/\bthis week\b/gi, '').trim();
  }
  // Check for "last week"
  else if (/\blast week\b/i.test(lowerQuery)) {
    // First, find the start of this week (Monday)
    const startOfThisWeek = new Date(now);
    const day = startOfThisWeek.getDay();
    const daysFromMonday = day === 0 ? 6 : day - 1; // Sunday is 0, Monday is 1
    startOfThisWeek.setDate(startOfThisWeek.getDate() - daysFromMonday);
    
    // Then go back 7 days to get last week's Monday
    const startOfLastWeek = new Date(startOfThisWeek);
    startOfLastWeek.setDate(startOfLastWeek.getDate() - 7);
    
    // Last week ends on Sunday (6 days after Monday)
    const endOfLastWeek = new Date(startOfLastWeek);
    endOfLastWeek.setDate(endOfLastWeek.getDate() + 6);
    
    startDate = formatDate(startOfDay(startOfLastWeek));
    endDate = formatDate(endOfDay(endOfLastWeek));
    cleanedQuery = cleanedQuery.replace(/\blast week\b/gi, '').trim();
  }
  // Check for "past N days"
  else {
    const pastDaysMatch = lowerQuery.match(/\b(?:past|last)\s+(\d+)\s+days?\b/i);
    if (pastDaysMatch) {
      const daysAgo = parseInt(pastDaysMatch[1], 10);
      const pastDate = new Date(now);
      pastDate.setDate(pastDate.getDate() - daysAgo);
      startDate = formatDate(startOfDay(pastDate));
      endDate = formatDate(endOfDay(now));
      cleanedQuery = cleanedQuery.replace(/\b(?:past|last)\s+\d+\s+days?\b/gi, '').trim();
    }
  }
  
  console.log(`📅 Parsed relative date from "${query}":`, { startDate, endDate, cleanedQuery });
  
  return { startDate, endDate, cleanedQuery };
}

// Helper function to validate assignee ID
// Supports: UUID, full name, first name only, last name only, or partial match
async function validateAssigneeId(assigneeId: string | undefined, defaultUserId: string, companyId: string, storage: any): Promise<string> {
  // If no assigneeId provided or if it's a known placeholder, use the default user
  if (!assigneeId || assigneeId === "your_user_id" || assigneeId === "cory_york") {
    return defaultUserId;
  }
  
  // Check if assigneeId looks like a UUID
  const uuidPattern = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
  
  if (uuidPattern.test(assigneeId)) {
    // It's a UUID - validate it exists in the database and belongs to the same company
    try {
      const user = await storage.getUser(assigneeId);
      if (user && user.companyId === companyId) {
        return assigneeId;
      }
    } catch (error) {
      // User doesn't exist or access denied, fall back to default
    }
    return defaultUserId;
  } else {
    // It's not a UUID - treat it as a name and search for the user
    // Support: exact match, first name match, last name match, partial name match
    try {
      const users = await storage.getUsersByCompany(companyId);
      const searchTerm = assigneeId.toLowerCase().trim();
      
      // Priority 1: Exact match on full name or username
      let userByName = users.find((u: any) => 
        u.name?.toLowerCase() === searchTerm ||
        u.username?.toLowerCase() === searchTerm
      );
      
      // Priority 2: First name match (e.g., "Wisdom" matches "Wisdom Obi")
      if (!userByName) {
        userByName = users.find((u: any) => {
          const firstName = u.name?.split(' ')[0]?.toLowerCase();
          return firstName === searchTerm;
        });
        if (userByName) {
          console.log(`validateAssigneeId: Found user by first name "${assigneeId}" -> ${userByName.id} (${userByName.name})`);
        }
      }
      
      // Priority 3: Last name match (e.g., "Obi" matches "Wisdom Obi")
      if (!userByName) {
        userByName = users.find((u: any) => {
          const nameParts = u.name?.split(' ') || [];
          const lastName = nameParts[nameParts.length - 1]?.toLowerCase();
          return lastName === searchTerm;
        });
        if (userByName) {
          console.log(`validateAssigneeId: Found user by last name "${assigneeId}" -> ${userByName.id} (${userByName.name})`);
        }
      }
      
      // Priority 4: Partial match - name contains the search term
      if (!userByName) {
        const partialMatches = users.filter((u: any) => 
          u.name?.toLowerCase().includes(searchTerm) ||
          u.username?.toLowerCase().includes(searchTerm)
        );
        // Only use partial match if there's exactly one result to avoid ambiguity
        if (partialMatches.length === 1) {
          userByName = partialMatches[0];
          console.log(`validateAssigneeId: Found user by partial match "${assigneeId}" -> ${userByName.id} (${userByName.name})`);
        } else if (partialMatches.length > 1) {
          console.log(`validateAssigneeId: Multiple partial matches for "${assigneeId}": ${partialMatches.map((u: any) => u.name).join(', ')}`);
        }
      }
      
      if (userByName) {
        console.log(`validateAssigneeId: Successfully resolved "${assigneeId}" -> ${userByName.id} (${userByName.name})`);
        return userByName.id;
      } else {
        console.log(`validateAssigneeId: No user found with name "${assigneeId}", using default user ${defaultUserId}`);
      }
    } catch (error) {
      console.error(`validateAssigneeId: Error searching for user by name:`, error);
    }
    
    // No match found, fall back to default user
    return defaultUserId;
  }
}

// Helper function to resolve team ID by name with precise matching
function resolveTeamByName(teamName: string, userTeams: any[]): any | null {
  if (!teamName || !userTeams || userTeams.length === 0) return null;
  
  const lowerTeamName = teamName.toLowerCase();
  
  // Try exact match first
  let match = userTeams.find(t => t.name.toLowerCase() === lowerTeamName);
  if (match) return match;
  
  // Try substring match (but only if there's exactly one match to avoid ambiguity)
  const substringMatches = userTeams.filter(t => t.name.toLowerCase().includes(lowerTeamName));
  if (substringMatches.length === 1) return substringMatches[0];
  
  // If multiple substring matches, return null to trigger error with options
  return null;
}

// Helper to build speaker identifier-to-label mapping from contents
// This ensures we remember speaker names even when later segments only have speakerIdentifier
function buildSpeakerMap(contents: any[]): Map<string, { label: string; originalName: string | null; isUser: boolean }> {
  const speakerMap = new Map<string, { label: string; originalName: string | null; isUser: boolean }>();
  let unknownSpeakerCount = 0;
  
  function processContent(items: any[]) {
    for (const item of items) {
      let identifier: string | null = null;
      
      // Determine the key for this speaker
      if (item.speakerIdentifier) {
        identifier = item.speakerIdentifier;
      } else if (item.speakerName && item.speakerName.trim() !== '') {
        // No identifier but has name - use speakerName as fallback key
        identifier = `name:${item.speakerName}`;
      }
      
      // Process speaker if we have an identifier
      if (identifier) {
        // If we've already seen this identifier with a name, keep that name
        if (!speakerMap.has(identifier) || !speakerMap.get(identifier)!.originalName) {
          // Determine label for this identifier
          if (item.speakerName && item.speakerName.trim() !== '') {
            // We have an actual name - store it
            speakerMap.set(identifier, {
              label: item.speakerName,
              originalName: item.speakerName,
              isUser: item.speakerIdentifier === 'user'
            });
          } else if (identifier === 'user' || item.speakerIdentifier === 'user') {
            // It's the user but no name
            speakerMap.set(identifier, {
              label: 'You',
              originalName: null,
              isUser: true
            });
          } else if (!speakerMap.has(identifier)) {
            // Unknown speaker - assign a number
            unknownSpeakerCount++;
            speakerMap.set(identifier, {
              label: `Speaker ${unknownSpeakerCount}`,
              originalName: null,
              isUser: false
            });
          }
        }
      }
      
      // Process children
      if (item.children && item.children.length > 0) {
        processContent(item.children);
      }
    }
  }
  
  processContent(contents);
  return speakerMap;
}

// Helper function to extract full transcript from Limitless contents array
export function extractTranscript(contents: any[]): string {
  if (!contents || contents.length === 0) {
    return '';
  }

  // Build speaker map first so we have consistent labels throughout
  const speakerMap = buildSpeakerMap(contents);
  let transcript = '';
  
  function processContent(items: any[], inheritedSpeaker: string | null = null) {
    for (const item of items) {
      let speakerLabel = inheritedSpeaker; // Start with inherited speaker from parent
      
      // Get speaker label from our map based on identifier or name
      let identifier: string | null = null;
      if (item.speakerIdentifier) {
        identifier = item.speakerIdentifier;
      } else if (item.speakerName && item.speakerName.trim() !== '') {
        identifier = `name:${item.speakerName}`;
      }
      
      if (identifier && speakerMap.has(identifier)) {
        speakerLabel = speakerMap.get(identifier)!.label;
      }
      
      // Add speaker label if we have content
      if (item.content && item.content.trim() !== '') {
        if (speakerLabel) {
          transcript += `\n[${speakerLabel}]: `;
        } else {
          // No speaker info, but we have content - just add it without label
          transcript += '\n';
        }
        transcript += item.content;
      }
      
      // Process children recursively, passing down the current speaker label
      if (item.children && item.children.length > 0) {
        processContent(item.children, speakerLabel);
      }
    }
  }
  
  processContent(contents);
  
  return transcript.trim();
}

// Helper function to extract speaker list from Limitless contents
// Returns normalized speaker objects with full metadata
export function extractSpeakers(contents: any[]): {
  id: string;
  label: string;
  originalName: string | null;
  isUser: boolean;
  source: 'speakerName' | 'speakerIdentifier' | 'inferred';
}[] {
  if (!contents || contents.length === 0) {
    return [];
  }

  // Reuse the shared speaker map builder
  const speakerMap = buildSpeakerMap(contents);
  
  // Convert map to array and determine source
  return Array.from(speakerMap.entries()).map(([id, data]) => {
    let source: 'speakerName' | 'speakerIdentifier' | 'inferred';
    if (data.originalName) {
      source = 'speakerName';
    } else if (id === 'user') {
      source = 'speakerIdentifier';
    } else {
      source = 'inferred';
    }
    
    return {
      id,
      label: data.label,
      originalName: data.originalName,
      isUser: data.isUser,
      source
    };
  });
}

// Helper function to create speaker summary string
export function createSpeakerSummary(speakers: ReturnType<typeof extractSpeakers>): string {
  if (speakers.length === 0) {
    return 'No speakers identified';
  }
  
  return speakers.map(s => s.label).join(', ');
}

// ============================================================================
// Daily.co Recording Helpers
// ============================================================================

// Parses Daily.co transcript content (WebVTT or JSON) into a speaker-attributed
// plain text transcript. Returns segments and a joined string.
export function parseDailyTranscript(content: string | null | undefined): {
  text: string;
  segments: Array<{ speaker: string | null; text: string; startTime?: string }>;
  speakers: string[];
} {
  if (!content) return { text: '', segments: [], speakers: [] };
  const trimmed = content.trim();
  const segments: Array<{ speaker: string | null; text: string; startTime?: string }> = [];
  const speakerSet = new Set<string>();

  // Try JSON first
  if (trimmed.startsWith('{') || trimmed.startsWith('[')) {
    try {
      const data = JSON.parse(trimmed);
      const items = Array.isArray(data) ? data : (data.results || data.segments || data.transcript || data.utterances || []);
      if (Array.isArray(items)) {
        for (const item of items) {
          const speaker = item.speaker || item.speaker_name || item.user_name || item.name || null;
          const text = item.text || item.transcript || item.content || '';
          const startTime = item.start || item.start_time || item.timestamp;
          if (text && typeof text === 'string') {
            if (speaker) speakerSet.add(String(speaker));
            segments.push({ speaker: speaker ? String(speaker) : null, text: text.trim(), startTime: startTime != null ? String(startTime) : undefined });
          }
        }
      }
    } catch {
      // fall through to VTT
    }
  }

  if (segments.length === 0 && trimmed.toUpperCase().includes('WEBVTT')) {
    // Parse WebVTT
    const lines = trimmed.split(/\r?\n/);
    let currentSpeaker: string | null = null;
    let currentText: string[] = [];
    let currentStart: string | undefined = undefined;
    const flush = () => {
      if (currentText.length > 0) {
        const text = currentText.join(' ').trim();
        if (text) {
          if (currentSpeaker) speakerSet.add(currentSpeaker);
          segments.push({ speaker: currentSpeaker, text, startTime: currentStart });
        }
      }
      currentText = [];
    };
    for (const rawLine of lines) {
      const line = rawLine.trim();
      if (!line || line === 'WEBVTT' || line.startsWith('NOTE') || /^\d+$/.test(line)) continue;
      const timestampMatch = line.match(/^(\d{2}:\d{2}:\d{2}\.\d{3})\s*-->\s*(\d{2}:\d{2}:\d{2}\.\d{3})/);
      if (timestampMatch) {
        flush();
        currentStart = timestampMatch[1];
        continue;
      }
      // Speaker tag: <v Alice>Hello</v> or "Alice: Hello"
      const vMatch = line.match(/^<v\s+([^>]+)>(.*?)(?:<\/v>)?$/i);
      if (vMatch) {
        if (currentText.length > 0) flush();
        currentSpeaker = vMatch[1].trim();
        const t = vMatch[2].replace(/<[^>]+>/g, '').trim();
        if (t) currentText.push(t);
        continue;
      }
      const colonMatch = line.match(/^([A-Z][A-Za-z0-9 .'_-]{0,40}):\s+(.+)$/);
      if (colonMatch && colonMatch[1].length < 40 && !colonMatch[2].startsWith('//')) {
        if (currentText.length > 0) flush();
        currentSpeaker = colonMatch[1].trim();
        currentText.push(colonMatch[2].trim());
        continue;
      }
      // Plain text line - append to current
      currentText.push(line.replace(/<[^>]+>/g, ''));
    }
    flush();
  }

  // Last-resort fallback: treat whole content as plain text
  if (segments.length === 0 && trimmed.length > 0) {
    segments.push({ speaker: null, text: trimmed });
  }

  const text = segments
    .map(s => (s.speaker ? `[${s.speaker}]: ${s.text}` : s.text))
    .join('\n');

  return { text, segments, speakers: Array.from(speakerSet) };
}

// Determine which recording IDs in a company a user can access.
// A user can see a recording if: they own it, OR the room is a team room and they
// belong to that team, OR the room is non-personal/public-team room they're in.
async function getAccessibleRecordings(
  userId: string,
  companyId: string,
  options: {
    startDate?: Date;
    endDate?: Date;
    teamId?: string;
    roomId?: string;
    recordingIds?: string[];
    limit?: number;
  } = {}
): Promise<Array<{ recording: typeof recordings.$inferSelect; room: typeof rooms.$inferSelect | null }>> {
  // Company-scope: confirm the user actually belongs to the active company before
  // returning anything. This prevents cross-tenant leakage for multi-company users.
  const userInCompany = await storage.isUserInCompany(userId, companyId).catch(() => false);
  if (!userInCompany) return [];

  // Personal rooms have no teamId/companyId of their own — anchor them to the
  // user's primary company (users.companyId). Personal recordings are visible
  // to the AI only when the active company matches that primary company; this
  // prevents multi-company users from pulling personal recordings into another
  // company's context.
  const me = await storage.getUser(userId).catch(() => null);
  const allowPersonal = !!me && me.companyId === companyId;

  const userTeams = await storage.getUserTeams(userId, companyId);
  const userTeamIds = userTeams.map(t => t.id);

  // Access rules (all company-scoped):
  //  - Team rooms: room.teamId must be in the user's teams *for this company*.
  //  - Personal rooms (no teamId): only when the active company is the user's
  //    primary company AND the user owns both the recording and the room.
  const accessClause = or(
    allowPersonal
      ? and(
          isNull(rooms.teamId),
          eq(recordings.ownerId, userId),
          eq(rooms.createdBy, userId),
        )
      : sql`false`,
    userTeamIds.length > 0 ? inArray(rooms.teamId, userTeamIds) : sql`false`
  );

  const filters: any[] = [accessClause];
  if (options.startDate) filters.push(gte(recordings.startedAt, options.startDate));
  if (options.endDate) filters.push(lte(recordings.startedAt, options.endDate));
  if (options.teamId) filters.push(eq(rooms.teamId, options.teamId));
  if (options.roomId) filters.push(eq(recordings.roomId, options.roomId));
  if (options.recordingIds && options.recordingIds.length > 0) {
    filters.push(inArray(recordings.id, options.recordingIds));
  }

  const rows = await db
    .select({ recording: recordings, room: rooms })
    .from(recordings)
    .leftJoin(rooms, eq(recordings.roomId, rooms.id))
    .where(and(...filters))
    .orderBy(desc(recordings.startedAt))
    .limit(options.limit ?? 200);

  return rows;
}

async function userCanAccessRecording(
  recordingId: string,
  userId: string,
  companyId: string
): Promise<{ allowed: boolean; recording?: typeof recordings.$inferSelect; room?: typeof rooms.$inferSelect | null }> {
  const [row] = await db
    .select({ recording: recordings, room: rooms })
    .from(recordings)
    .leftJoin(rooms, eq(recordings.roomId, rooms.id))
    .where(eq(recordings.id, recordingId))
    .limit(1);
  if (!row) return { allowed: false };

  // Company-scope guard up front
  const userInCompany = await storage.isUserInCompany(userId, companyId).catch(() => false);
  if (!userInCompany) return { allowed: false };

  // Team rooms: must be in user's teams for this company
  if (row.room?.teamId) {
    const userTeams = await storage.getUserTeams(userId, companyId);
    if (userTeams.some(t => t.id === row.room!.teamId)) {
      return { allowed: true, recording: row.recording, room: row.room };
    }
    return { allowed: false };
  }
  // Personal/non-team rooms: only accessible when the active company is the
  // user's primary company AND they own both the recording and the room. This
  // prevents personal recordings leaking across companies for multi-company users.
  const me = await storage.getUser(userId).catch(() => null);
  if (
    me &&
    me.companyId === companyId &&
    row.recording.ownerId === userId &&
    row.room &&
    row.room.createdBy === userId
  ) {
    return { allowed: true, recording: row.recording, room: row.room };
  }
  return { allowed: false };
}

// Get the linked liveMeetingSession (if any) for a recording, for summary + participants
async function getLiveSessionForRecording(recordingId: string) {
  const [session] = await db
    .select()
    .from(liveMeetingSessions)
    .where(eq(liveMeetingSessions.recordingId, recordingId))
    .limit(1);
  return session || null;
}

// Resolve participant user names from an array of user IDs
async function resolveParticipantNames(userIds: string[] | null | undefined): Promise<Array<{ id: string; name: string }>> {
  if (!userIds || userIds.length === 0) return [];
  const users = await Promise.all(userIds.map(id => storage.getUser(id).catch(() => null)));
  return users.filter((u): u is User => !!u).map(u => ({ id: u.id, name: u.name }));
}

function formatRecordingDate(d: Date | null | undefined, tz: string): string {
  if (!d) return 'unknown date';
  try {
    return new Intl.DateTimeFormat('en-US', {
      year: 'numeric', month: 'short', day: 'numeric',
      hour: 'numeric', minute: '2-digit', timeZone: tz
    }).format(new Date(d));
  } catch {
    return new Date(d).toISOString();
  }
}

function buildRecordingDeepLink(recordingId: string): string {
  return `/recordings/${recordingId}`;
}

// Build a ranked snippet from a transcript around a query match
function rankRecordingMatch(
  query: string,
  fields: { title?: string | null; summary?: string | null; transcript?: string | null }
): { score: number; snippet: string | null } {
  const q = query.toLowerCase().trim();
  if (!q) return { score: 0, snippet: null };
  const terms = q.split(/\s+/).filter(t => t.length >= 2);
  if (terms.length === 0) return { score: 0, snippet: null };

  let score = 0;
  const title = (fields.title || '').toLowerCase();
  const summary = (fields.summary || '').toLowerCase();
  const transcript = (fields.transcript || '').toLowerCase();

  for (const term of terms) {
    if (title.includes(term)) score += 5;
    if (summary.includes(term)) score += 3;
    if (transcript.includes(term)) score += 1;
  }
  // Also reward exact-phrase matches
  if (title.includes(q)) score += 10;
  if (summary.includes(q)) score += 6;
  if (transcript.includes(q)) score += 2;

  let snippet: string | null = null;
  const sources = [
    { text: fields.summary || '', source: 'summary' },
    { text: fields.transcript || '', source: 'transcript' },
  ];
  for (const { text } of sources) {
    if (!text) continue;
    const lower = text.toLowerCase();
    let idx = lower.indexOf(q);
    if (idx === -1) {
      for (const term of terms) {
        idx = lower.indexOf(term);
        if (idx !== -1) break;
      }
    }
    if (idx !== -1) {
      const start = Math.max(0, idx - 120);
      const end = Math.min(text.length, idx + 200);
      snippet = (start > 0 ? '…' : '') + text.substring(start, end).replace(/\s+/g, ' ').trim() + (end < text.length ? '…' : '');
      break;
    }
  }
  return { score, snippet };
}

// Cross-reference helpers: find goal/metric/team/user/todo/issue mentions in a string
async function findCrossReferences(
  text: string,
  companyId: string
): Promise<{
  goals: Array<{ id: string; title: string }>;
  metrics: Array<{ id: string; name: string }>;
  people: Array<{ id: string; name: string }>;
  teams: Array<{ id: string; name: string }>;
  todos: Array<{ id: string; title: string }>;
  issues: Array<{ id: string; title: string }>;
}> {
  const lower = (text || '').toLowerCase();
  if (!lower) return { goals: [], metrics: [], people: [], teams: [], todos: [], issues: [] };

  const [companyGoals, companyTeams, companyUsers] = await Promise.all([
    storage.getCompanyLevelGoals(companyId).catch(() => [] as any[]),
    storage.getTeamsByCompany(companyId).catch(() => [] as any[]),
    storage.getUsersByCompany(companyId).catch(() => [] as any[]),
  ]);

  const goalsHit = (companyGoals as any[])
    .filter(g => g.title && g.title.length >= 4 && lower.includes(g.title.toLowerCase()))
    .slice(0, 8)
    .map(g => ({ id: g.id, title: g.title }));

  const teamsHit = (companyTeams as any[])
    .filter(t => t.name && t.name.length >= 3 && lower.includes(t.name.toLowerCase()))
    .slice(0, 8)
    .map(t => ({ id: t.id, name: t.name }));

  const peopleHit = (companyUsers as any[])
    .filter(u => u.name && u.name.length >= 3 && lower.includes(u.name.toLowerCase()))
    .slice(0, 8)
    .map(u => ({ id: u.id, name: u.name }));

  // Metrics (line items) lookup - company-scoped via team or owner membership.
  let metricsHit: Array<{ id: string; name: string }> = [];
  try {
    const companyTeamIds = (companyTeams as any[]).map(t => t.id).filter(Boolean);
    const companyUserIds = (companyUsers as any[]).map(u => u.id).filter(Boolean);
    const tenantClause = or(
      companyTeamIds.length > 0 ? inArray(scorecardLineItems.teamId, companyTeamIds) : sql`false`,
      companyUserIds.length > 0 ? inArray(scorecardLineItems.ownerId, companyUserIds) : sql`false`,
    );
    const rows = await db
      .select({ id: scorecardLineItems.id, name: scorecardLineItems.title })
      .from(scorecardLineItems)
      .where(tenantClause)
      .limit(500);
    metricsHit = rows
      .filter(m => m.name && m.name.length >= 3 && lower.includes(m.name.toLowerCase()))
      .slice(0, 8);
  } catch {
    // ignore
  }

  // Todos + issues lookup - company-scoped via teamId in company teams.
  let todosHit: Array<{ id: string; title: string }> = [];
  let issuesHit: Array<{ id: string; title: string }> = [];
  try {
    const companyTeamIds = (companyTeams as any[]).map(t => t.id).filter(Boolean);
    if (companyTeamIds.length > 0) {
      const [todoRows, issueRows] = await Promise.all([
        db.select({ id: todos.id, title: todos.title })
          .from(todos)
          .where(inArray(todos.teamId, companyTeamIds))
          .limit(500),
        db.select({ id: issuesTable.id, title: issuesTable.title })
          .from(issuesTable)
          .where(inArray(issuesTable.teamId, companyTeamIds))
          .limit(500),
      ]);
      todosHit = todoRows
        .filter(t => t.title && t.title.length >= 4 && lower.includes(t.title.toLowerCase()))
        .slice(0, 8);
      issuesHit = issueRows
        .filter(i => i.title && i.title.length >= 4 && lower.includes(i.title.toLowerCase()))
        .slice(0, 8);
    }
  } catch {
    // ignore
  }

  return { goals: goalsHit, metrics: metricsHit, people: peopleHit, teams: teamsHit, todos: todosHit, issues: issuesHit };
}

// Helper function to chunk long transcripts to stay within token limits
export function chunkTranscript(transcript: string, maxTokens: number = 3000): string {
  if (!transcript) return '';
  
  // Rough approximation: 1 token ≈ 4 characters
  const maxChars = maxTokens * 4;
  
  if (transcript.length <= maxChars) {
    return transcript;
  }
  
  // Find a good breaking point (end of sentence or speaker turn)
  let breakPoint = maxChars;
  
  // Try to break at a speaker change
  const speakerBreak = transcript.lastIndexOf('\n[', maxChars);
  if (speakerBreak > maxChars * 0.7) {
    breakPoint = speakerBreak;
  } else {
    // Try to break at sentence end
    const sentenceBreaks = ['. ', '? ', '! ', '\n'];
    for (const delimiter of sentenceBreaks) {
      const pos = transcript.lastIndexOf(delimiter, maxChars);
      if (pos > maxChars * 0.7) {
        breakPoint = pos + delimiter.length;
        break;
      }
    }
  }
  
  return transcript.substring(0, breakPoint) + '\n\n[TRANSCRIPT TRUNCATED - Use get_limitless_transcript for full content]';
}

// Helper function to format Limitless timestamps in user's timezone
function formatLimitlessTimestamp(isoString: string | undefined, userTimezone: string): { 
  localTime: string; 
  timeDescription: string;
  date: string;
  dayOfWeek: string;
} | null {
  if (!isoString) return null;
  
  try {
    const date = new Date(isoString);
    if (isNaN(date.getTime())) return null;
    
    // Convert to user's timezone
    const zonedDate = toZonedTime(date, userTimezone);
    
    // Format as readable time (e.g., "2:30 PM")
    const timeFormatter = new Intl.DateTimeFormat('en-US', {
      hour: 'numeric',
      minute: '2-digit',
      hour12: true,
      timeZone: userTimezone
    });
    
    // Format full date (e.g., "November 12, 2025")
    const dateFormatter = new Intl.DateTimeFormat('en-US', {
      year: 'numeric',
      month: 'long',
      day: 'numeric',
      timeZone: userTimezone
    });
    
    // Get day of week (e.g., "Tuesday")
    const dayFormatter = new Intl.DateTimeFormat('en-US', {
      weekday: 'long',
      timeZone: userTimezone
    });
    
    // Get timezone abbreviation
    const timezoneName = new Intl.DateTimeFormat('en-US', {
      timeZoneName: 'short',
      timeZone: userTimezone
    }).formatToParts(date).find(part => part.type === 'timeZoneName')?.value || '';
    
    return {
      localTime: isoString, // Keep original ISO for precision
      timeDescription: `${timeFormatter.format(zonedDate)} ${timezoneName}`,
      date: dateFormatter.format(zonedDate),
      dayOfWeek: dayFormatter.format(zonedDate)
    };
  } catch (error) {
    console.error('Error formatting timestamp:', error);
    return null;
  }
}

export interface ToolFunction {
  name: string;
  description: string;
  parameters: {
    type: string;
    properties: Record<string, any>;
    required?: string[];
  };
  execute: (params: any, context: { userId: string; companyId: string; userTimezone?: string }) => Promise<any>;
}

export const aiToolFunctions: ToolFunction[] = [
  // Limitless AI Integration
  {
    name: "search_limitless_lifelogs",
    description: "SEARCH USER'S LIMITLESS RECORDINGS - Use when user asks about past conversations, meetings, or things they discussed. IMPORTANT: When user mentions time/date (yesterday, today, last week), ALWAYS provide startDate and endDate parameters for accurate results. Each result includes: (1) EXACT timestamps (startTimeFormatted, endTimeFormatted) showing when during the day the conversation happened - ALWAYS mention these times; (2) speakers array with participant names and speakerSummary for easy reference - ALWAYS mention who was present using actual names when available. Examples: 'what did I talk about yesterday' (provide yesterday's date), 'search my recordings for project updates' (no date needed), 'what did I discuss in my last meeting' (provide today's date). This searches the user's Limitless AI pendant recordings with optional date filtering.",
    parameters: {
      type: "object",
      properties: {
        query: { type: "string", description: "Natural language search query describing what to look for in the user's recordings (without date/time references - use startDate/endDate instead)" },
        startDate: { type: "string", description: "Optional: Start date for filtering recordings in YYYY-MM-DD format. Use when user mentions specific dates or relative dates like 'yesterday', 'last week', etc." },
        endDate: { type: "string", description: "Optional: End date for filtering recordings in YYYY-MM-DD format. Use when user mentions specific dates or relative dates like 'yesterday', 'today', etc." },
        timezone: { type: "string", description: "Optional: IANA timezone string (e.g., 'America/Los_Angeles'). Defaults to user's configured timezone." }
      },
      required: ["query"]
    },
    execute: async (params, context) => {
      try {
        const user = await storage.getUser(context.userId);
        
        if (!user?.limitlessApiKey) {
          return {
            success: false,
            results: [],
            message: "Limitless API key not configured. User needs to connect their Limitless account in settings."
          };
        }

        // Get user's timezone (from context, params, or user profile, default to UTC)
        const userTimezone = params.timezone || context.userTimezone || user.timezone || 'UTC';
        
        // Determine date filtering: use explicit params if provided, otherwise parse from query
        let startDate = params.startDate;
        let endDate = params.endDate;
        let searchQuery = params.query;
        
        // If no explicit dates provided, try to parse from query text
        if (!startDate && !endDate) {
          const parsed = parseRelativeDateFromQuery(params.query, userTimezone);
          startDate = parsed.startDate;
          endDate = parsed.endDate;
          searchQuery = parsed.cleanedQuery || params.query; // Use cleaned query if dates were extracted
        }
        
        console.log(`🔍 Limitless search params:`, { searchQuery, startDate, endDate, userTimezone });

        // Search lifelogs using natural language query with date filtering
        const searchParams = new URLSearchParams();
        if (searchQuery) {
          searchParams.append('search', searchQuery);
        }
        if (startDate) {
          searchParams.append('startDate', startDate);
        }
        if (endDate) {
          searchParams.append('endDate', endDate);
        }
        searchParams.append('timezone', userTimezone);
        searchParams.append('sort', 'desc');
        searchParams.append('limit', '5'); // Limit to 5 results to avoid token limits

        const response = await fetch(
          `https://api.limitless.ai/v1/lifelogs?${searchParams.toString()}`,
          {
            headers: {
              'X-API-Key': user.limitlessApiKey
            }
          }
        );

        if (!response.ok) {
          if (response.status === 401) {
            return {
              success: false,
              results: [],
              message: "Invalid Limitless API key. User needs to reconnect their Limitless account."
            };
          }
          if (response.status === 429) {
            return {
              success: false,
              results: [],
              message: "Limitless API rate limit exceeded. Please try again later."
            };
          }
          throw new Error(`Limitless API error: ${response.statusText}`);
        }

        const data = await response.json();
        const lifelogs = data.data?.lifelogs || [];

        // For each lifelog, fetch the detailed version with full transcript
        const resultsWithTranscripts = await Promise.all(
          lifelogs.slice(0, 3).map(async (lifelog: any) => { // Limit to 3 for performance
            try {
              // Fetch individual lifelog for full transcript
              const detailResponse = await fetch(
                `https://api.limitless.ai/v1/lifelogs/${lifelog.id}`,
                {
                  headers: {
                    'X-API-Key': user.limitlessApiKey!
                  }
                }
              );

              if (detailResponse.ok) {
                const detailData = await detailResponse.json();
                const detailedLog = detailData.data?.lifelog;
                
                // Extract full transcript from contents array
                const fullTranscript = extractTranscript(detailedLog?.contents || []);
                // Chunk the transcript to stay within token limits
                const chunkedTranscript = chunkTranscript(fullTranscript, 2000);
                
                // Extract speaker information
                const speakers = extractSpeakers(detailedLog?.contents || []);
                const speakerSummary = createSpeakerSummary(speakers);
                
                // Debug logging for missing speaker names
                if (speakers.some(s => s.source !== 'speakerName')) {
                  console.log(`⚠️ Limitless lifelog ${lifelog.id} has speakers without names:`, 
                    speakers.filter(s => s.source !== 'speakerName').map(s => ({ label: s.label, source: s.source }))
                  );
                }
                
                // Format timestamps in user's timezone for clarity
                const startTimeFormatted = formatLimitlessTimestamp(lifelog.startTime, userTimezone);
                const endTimeFormatted = formatLimitlessTimestamp(lifelog.endTime, userTimezone);
                
                return {
                  id: lifelog.id,
                  title: lifelog.title,
                  summary: lifelog.markdown,
                  transcript: chunkedTranscript,
                  fullTranscriptLength: fullTranscript.length,
                  speakers: speakers,
                  speakerSummary: speakerSummary,
                  startTime: lifelog.startTime, // Keep original ISO for precision
                  endTime: lifelog.endTime,
                  startTimeFormatted: startTimeFormatted?.timeDescription,
                  endTimeFormatted: endTimeFormatted?.timeDescription,
                  date: startTimeFormatted?.date,
                  dayOfWeek: startTimeFormatted?.dayOfWeek,
                  isStarred: lifelog.isStarred
                };
              }
            } catch (err) {
              console.error(`Error fetching detail for lifelog ${lifelog.id}:`, err);
            }
            
            // Fallback to summary only if detail fetch fails
            const startTimeFormatted = formatLimitlessTimestamp(lifelog.startTime, userTimezone);
            const endTimeFormatted = formatLimitlessTimestamp(lifelog.endTime, userTimezone);
            
            return {
              id: lifelog.id,
              title: lifelog.title,
              summary: lifelog.markdown,
              transcript: null,
              startTime: lifelog.startTime,
              endTime: lifelog.endTime,
              startTimeFormatted: startTimeFormatted?.timeDescription,
              endTimeFormatted: endTimeFormatted?.timeDescription,
              date: startTimeFormatted?.date,
              dayOfWeek: startTimeFormatted?.dayOfWeek,
              isStarred: lifelog.isStarred
            };
          })
        );

        return {
          success: true,
          results: resultsWithTranscripts,
          count: resultsWithTranscripts.length,
          message: resultsWithTranscripts.length > 0 
            ? `Found ${resultsWithTranscripts.length} relevant recording(s) with full transcripts from your Limitless pendant.`
            : "No relevant recordings found in your Limitless lifelogs."
        };
      } catch (error) {
        console.error('Error searching lifelogs:', error);
        return {
          success: false,
          results: [],
          message: "Failed to search Limitless recordings. Please try again."
        };
      }
    }
  },

  {
    name: "get_limitless_transcript",
    description: "GET FULL TRANSCRIPT OF A SPECIFIC RECORDING - Use this when you need to get the complete, detailed transcript of a specific Limitless recording by its ID. The result includes: (1) EXACT timestamps (startTimeFormatted, endTimeFormatted) showing when during the day the conversation happened; (2) speakers array with participant names and speakerSummary - ALWAYS mention who was present using actual names when available. Useful when user asks for details about a specific conversation or meeting.",
    parameters: {
      type: "object",
      properties: {
        lifelogId: { type: "string", description: "The ID of the lifelog to retrieve the full transcript for" }
      },
      required: ["lifelogId"]
    },
    execute: async (params, context) => {
      try {
        const user = await storage.getUser(context.userId);
        
        if (!user?.limitlessApiKey) {
          return {
            success: false,
            message: "Limitless API key not configured. User needs to connect their Limitless account in settings."
          };
        }

        // Fetch the specific lifelog with full transcript
        const response = await fetch(
          `https://api.limitless.ai/v1/lifelogs/${params.lifelogId}`,
          {
            headers: {
              'X-API-Key': user.limitlessApiKey
            }
          }
        );

        if (!response.ok) {
          if (response.status === 401) {
            return {
              success: false,
              message: "Invalid Limitless API key. User needs to reconnect their Limitless account."
            };
          }
          if (response.status === 404) {
            return {
              success: false,
              message: "Recording not found. The lifelog ID may be incorrect or the recording may have been deleted."
            };
          }
          if (response.status === 429) {
            return {
              success: false,
              message: "Limitless API rate limit exceeded. Please try again later."
            };
          }
          throw new Error(`Limitless API error: ${response.statusText}`);
        }

        const data = await response.json();
        const lifelog = data.data?.lifelog;
        
        if (!lifelog) {
          return {
            success: false,
            message: "No data found for this recording."
          };
        }

        // Extract full transcript from contents array
        const fullTranscript = extractTranscript(lifelog.contents || []);
        
        // Extract speaker information
        const speakers = extractSpeakers(lifelog.contents || []);
        const speakerSummary = createSpeakerSummary(speakers);
        
        // Debug logging for missing speaker names
        if (speakers.some(s => s.source !== 'speakerName')) {
          console.log(`⚠️ Limitless lifelog ${params.lifelogId} has speakers without names:`, 
            speakers.filter(s => s.source !== 'speakerName').map(s => ({ label: s.label, source: s.source }))
          );
        }
        
        // Get user's timezone and format timestamps
        const userTimezone = context.userTimezone || user.timezone || 'UTC';
        const startTimeFormatted = formatLimitlessTimestamp(lifelog.startTime, userTimezone);
        const endTimeFormatted = formatLimitlessTimestamp(lifelog.endTime, userTimezone);
        
        return {
          success: true,
          lifelog: {
            id: lifelog.id,
            title: lifelog.title,
            summary: lifelog.markdown,
            fullTranscript: fullTranscript,
            speakers: speakers,
            speakerSummary: speakerSummary,
            startTime: lifelog.startTime,
            endTime: lifelog.endTime,
            startTimeFormatted: startTimeFormatted?.timeDescription,
            endTimeFormatted: endTimeFormatted?.timeDescription,
            date: startTimeFormatted?.date,
            dayOfWeek: startTimeFormatted?.dayOfWeek,
            isStarred: lifelog.isStarred,
            updatedAt: lifelog.updatedAt
          },
          message: fullTranscript ? 
            "Successfully retrieved the full transcript of the recording." : 
            "Recording found but no transcript content available."
        };
      } catch (error) {
        console.error('Error fetching lifelog transcript:', error);
        return {
          success: false,
          message: "Failed to retrieve the recording transcript. Please try again."
        };
      }
    }
  },

  // Web Search - Live Internet Search
  {
    name: "web_search",
    description: "SEARCH THE INTERNET FOR LIVE, REAL-TIME INFORMATION - Use this when user asks about: (1) Current events or recent news, (2) Up-to-date facts, prices, or statistics, (3) Information that may have changed recently, (4) Topics you're unsure about and need verification, (5) Weather, stock prices, sports scores, (6) Latest technology updates or releases. Examples: 'What's the latest news on AI?', 'What's the current price of Bitcoin?', 'What happened today in tech?', 'Tell me about recent developments in [topic]'. This searches the live internet and returns current information with source citations.",
    parameters: {
      type: "object",
      properties: {
        query: { 
          type: "string", 
          description: "The search query - be specific and descriptive for best results" 
        }
      },
      required: ["query"]
    },
    execute: async (params, context) => {
      try {
        console.log(`🔍 WEB_SEARCH: Querying Perplexity with: "${params.query}"`);
        
        // Import Perplexity function dynamically
        const { queryPerplexity } = await import("./perplexity");
        
        const result = await queryPerplexity(params.query);
        
        console.log(`✅ WEB_SEARCH: Got response with ${result.citations.length} citations`);
        console.log(`📝 WEB_SEARCH: Content preview: ${result.content.substring(0, 200)}...`);
        
        return {
          success: true,
          content: result.content,
          citations: result.citations,
          citationCount: result.citations.length,
          message: `Found information from ${result.citations.length} source(s). Always cite the sources when presenting this information to the user.`
        };
      } catch (error: any) {
        console.error('Error in web_search:', error);
        
        // Check if it's a configuration error
        if (error.message?.includes('PERPLEXITY_API_KEY')) {
          return {
            success: false,
            content: null,
            citations: [],
            message: "Web search is not configured. The Perplexity API key needs to be set up in the system settings."
          };
        }
        
        return {
          success: false,
          content: null,
          citations: [],
          message: `Failed to search the web: ${error.message || 'Unknown error'}`
        };
      }
    }
  },

  // Goals - Read/Write
  {
    name: "list_goals",
    description: "LIST GOALS - MANDATORY when user asks about goals. By default returns ALL goals the user can see across their teams. Pass assigneeId ONLY when asking about a SPECIFIC OTHER person's goals by name. Pass teamId to filter to a specific team.",
    parameters: {
      type: "object",
      properties: {
        teamId: { type: "string", description: "Optional team ID to filter goals to a specific team" },
        assigneeId: { type: "string", description: "ONLY use when asking about a SPECIFIC OTHER person's goals by name. Do NOT pass this for 'my goals' queries." }
      }
    },
    execute: async (params, context) => {
      const enrichGoalsWithLatestUpdate = async (goals: any[]) => {
        const goalsWithUpdates = await Promise.all(
          goals.map(async (g: any) => {
            const latestUpdate = await storage.getLatestGoalUpdate(g.id);
            return { ...g, latestUpdate: latestUpdate || null };
          })
        );
        return goalsWithUpdates;
      };

      const trimGoalsForAI = (goals: any[]) => {
        return goals.map((g: any) => ({
          id: g.id,
          title: g.title,
          status: g.status,
          priority: g.priority,
          progress: g.progress,
          dueDate: g.dueDate,
          createdAt: g.createdAt,
          assigneeId: g.assigneeId,
          teamId: g.teamId,
          teams: g.teams?.map((t: any) => ({ id: t.id, name: t.name })),
          milestoneCount: g.milestones?.length || 0,
          milestonesComplete: g.milestones?.filter((m: any) => m.completed).length || 0,
          milestones: g.milestones?.slice(0, 5).map((m: any) => ({
            id: m.id,
            title: m.title,
            completed: m.completed,
            dueDate: m.dueDate
          })),
          latestUpdate: g.latestUpdate
            ? {
                content: g.latestUpdate.content?.slice(0, 200) ?? '',
                createdAt: g.latestUpdate.createdAt
              }
            : null
        }));
      };

      if (params.teamId) {
        const goals = await enrichGoalsWithLatestUpdate(await storage.getGoalsByTeam(params.teamId));
        return trimGoalsForAI(goals);
      }
      if (params.assigneeId) {
        let assigneeId = params.assigneeId;
        if (!params.assigneeId.match(/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i)) {
          const currentUser = await storage.getUser(context.userId);
          const searchName = params.assigneeId.toLowerCase();
          const currentUserName = currentUser?.name?.toLowerCase() || '';
          const currentUserFirstName = currentUserName.split(' ')[0];
          
          if (currentUserName === searchName || currentUserFirstName === searchName || 
              currentUser?.username?.toLowerCase() === searchName) {
            console.log(`list_goals: "${params.assigneeId}" matches current user, fetching all team goals`);
            const goals = await enrichGoalsWithLatestUpdate(await storage.getGoalsByAllTeams(context.userId, context.companyId));
            console.log(`list_goals: Found ${goals.length} goals for current user`);
            return trimGoalsForAI(goals);
          }
          
          const users = await storage.getUsersByCompany(context.companyId);
          const userByName = users.find((u: any) => 
            u.name?.toLowerCase() === searchName ||
            u.username?.toLowerCase() === searchName ||
            u.name?.toLowerCase().split(' ')[0] === searchName
          );
          if (userByName) {
            assigneeId = userByName.id;
            console.log(`list_goals: Found user by name "${params.assigneeId}" -> ${assigneeId}`);
          } else {
            console.log(`list_goals: No user found with name "${params.assigneeId}", defaulting to current user`);
            const goals = await enrichGoalsWithLatestUpdate(await storage.getGoalsByAllTeams(context.userId, context.companyId));
            console.log(`list_goals: Found ${goals.length} goals for current user`);
            return trimGoalsForAI(goals);
          }
        }
        const goals = await enrichGoalsWithLatestUpdate(await storage.getGoalsByUser(assigneeId, context.companyId));
        console.log(`list_goals: Found ${goals.length} goals assigned to user ${assigneeId}`);
        return trimGoalsForAI(goals);
      }
      console.log(`list_goals: Fetching all goals for user ${context.userId} in company ${context.companyId}`);
      const goals = await enrichGoalsWithLatestUpdate(await storage.getGoalsByAllTeams(context.userId, context.companyId));
      console.log(`list_goals: Found ${goals.length} goals`);
      return trimGoalsForAI(goals);
    }
  },
  
  {
    name: "create_goal",
    description: "CREATE A NEW GOAL - Use when user wants to create/add/make a goal. Goals help organize and track progress toward larger objectives. After creating, you can link todos to this goal.",
    parameters: {
      type: "object",
      properties: {
        title: { type: "string", description: "Goal title - be specific and actionable" },
        description: { type: "string", description: "Detailed description of what the goal aims to achieve" },
        teamId: { type: "string", description: "Team ID for the goal - use list_teams to find team IDs or use team names like 'leadership', 'development', etc." },
        dueDate: { type: "string", description: "Due date in ISO format (e.g., '2025-12-31')" },
        priority: { type: "string", enum: ["company", "team", "personal"], description: "Goal level - company for organization-wide, team for team-specific, personal for individual goals" }
      },
      required: ["title"]
    },
    execute: async (params, context) => {
      if (!context.userId) {
        console.error("create_goal: Missing userId in context");
        throw new Error("User authentication required");
      }

      let teamId = params.teamId;
      // Always get user's teams to ensure we use valid team IDs - filter by active company
      const userTeams = await storage.getUserTeams(context.userId, context.companyId);
      if (!userTeams || userTeams.length === 0) {
        console.error(`create_goal: No teams available for user ${context.userId} in company ${context.companyId}`);
        throw new Error("No team available for user in this organization");
      }
      
      // If no teamId provided or if it's a placeholder/invalid ID, try to find team by name or use user's first team
      if (!teamId || teamId === "your_team_id" || teamId.startsWith("team_") || !userTeams.find(t => t.id === teamId)) {
        // If teamId looks like a team name (not a UUID), try to find it by name
        if (teamId && !teamId.includes("-") && teamId !== "your_team_id") {
          const teamByName = userTeams.find(t => t.name.toLowerCase().includes(teamId.toLowerCase()));
          if (teamByName) {
            teamId = teamByName.id;
            console.log(`create_goal: Found team by name "${teamId}" -> ${teamByName.id} for user ${context.userId}`);
          } else {
            // Team name not found - return error with available teams
            const teamOptions = userTeams.map(t => `"${t.name}" (ID: ${t.id})`).join(", ");
            throw new Error(`Team "${params.teamId}" not found. Available teams: ${teamOptions}`);
          }
        } else {
          // No team specified - for personal goals, default to user's private team
          if (params.priority === "personal") {
            // Find user's private team (contains "Private" in name or is the first team)
            const privateTeam = userTeams.find(t => 
              t.name.toLowerCase().includes("private") || 
              t.name.toLowerCase().includes(context.userId) ||
              t.isPrivate
            ) || userTeams[0]; // Fall back to first team if no private team found
            
            teamId = privateTeam.id;
            console.log(`create_goal: Auto-selected private team "${privateTeam.name}" (${privateTeam.id}) for personal goal`);
          } else {
            // For non-personal goals, require explicit team selection with numbered options
            const teamOptions = formatTeamOptions(userTeams);
            throw new Error(promptTeamSelection(teamOptions, " for this goal"));
          }
        }
      }

      const newGoal = await storage.createGoal({
        title: params.title,
        description: params.description,
        dueDate: params.dueDate ? new Date(params.dueDate) : null,
        priority: params.priority || "personal",
        assigneeId: context.userId
      }, [teamId]);
      
      // Broadcast cache invalidation for goal-related data
      webSocketBroadcaster.broadcastCacheInvalidation(context.companyId, [
        `/api/users/${context.userId}/goals`,
        `/api/teams/${teamId}/goals`,
        `/api/goals`,
        `/api/dashboard/stats`,
        `/api/dashboard/stats/${teamId}`
      ], {
        userId: context.userId,
        action: 'create',
        entityType: 'goal',
        entityId: newGoal.id
      });
      
      console.log(`create_goal: Successfully created goal "${params.title}" and broadcasted cache invalidation`);
      return newGoal;
    }
  },
  
  {
    name: "list_teams",
    description: "LIST ALL TEAMS - Use this to show user their available teams when they need to specify a team for goals or todos. Essential when user doesn't specify which team.",
    parameters: {
      type: "object",
      properties: {}
    },
    execute: async (params, context) => {
      // Filter teams by active company for multi-org isolation
      const teams = await storage.getUserTeams(context.userId, context.companyId);
      return teams.map(team => ({
        id: team.id,
        name: team.name,
        description: team.description
      }));
    }
  },
  
  {
    name: "find_goal_by_title",
    description: "FIND GOAL BY TITLE - Quick way to find a goal ID by its title or partial title. Use this before create_todo or update_todo when you know the goal name but need the ID.",
    parameters: {
      type: "object",
      properties: {
        goalTitle: { type: "string", description: "Goal title or partial title to search for" },
        teamId: { type: "string", description: "Optional team ID to narrow search scope" }
      },
      required: ["goalTitle"]
    },
    execute: async (params, context) => {
      // Filter by active company for multi-org isolation
      const goals = params.teamId 
        ? await storage.getGoalsByTeam(params.teamId)
        : await storage.getGoalsByAllTeams(context.userId, context.companyId);
      
      console.log(`🔍 find_goal_by_title: Searching for "${params.goalTitle}" among ${goals.length} goals`);
      
      const searchTerms = params.goalTitle.toLowerCase().split(' ').filter((term: string) => term.length > 2); // Split search into words, ignore short words
      
      // Score each goal based on how many search terms match
      const scoredGoals = goals.map((goal: any) => {
        const goalTitle = goal.title.toLowerCase();
        const matchCount = searchTerms.filter((term: string) => goalTitle.includes(term)).length;
        return { goal, score: matchCount };
      });
      
      // Filter to goals with at least half the search terms matching
      const threshold = Math.max(1, Math.ceil(searchTerms.length / 2));
      const matchingGoals = scoredGoals
        .filter(({ score }) => score >= threshold)
        .sort((a, b) => b.score - a.score) // Sort by best match first
        .map(({ goal }) => goal);
      
      console.log(`🔍 find_goal_by_title: Found ${matchingGoals.length} matching goals`);
      
      if (matchingGoals.length === 0) {
        throw new Error(`No goals found matching "${params.goalTitle}". Please use list_goals to see all available goals or ask the user to be more specific.`);
      }
      
      return { 
        goals: matchingGoals.map((goal: any) => ({
          id: goal.id,
          title: goal.title,
          description: goal.description,
          status: goal.status,
          dueDate: goal.dueDate
        }))
      };
    }
  },
  
  {
    name: "update_goal",
    description: "Update an existing goal",
    parameters: {
      type: "object",
      properties: {
        goalId: { type: "string", description: "Goal ID to update" },
        updates: {
          type: "object",
          properties: {
            title: { type: "string" },
            description: { type: "string" },
            progress: { type: "number", minimum: 0, maximum: 100 },
            status: { type: "string", enum: ["on_track", "off_track", "completed", "failed", "cancelled", "archived"] }
          }
        }
      },
      required: ["goalId", "updates"]
    },
    execute: async (params, context) => {
      return await storage.updateGoal(params.goalId, params.updates);
    }
  },

  {
    name: "update_goal_latest_update",
    description: "POST A STATUS UPDATE TO A GOAL - Use when the user wants to post a progress note, status update, or latest update to an existing goal. For example: 'Update my Q2 Revenue goal: we closed two new deals this week' or 'Add an update to the Marketing goal saying we launched the campaign'. You can identify the goal by its ID (goalId) OR by name/partial name (goalSearch) — the tool will resolve the goal automatically. If the name matches multiple goals the tool will return the options for the user to clarify.",
    parameters: {
      type: "object",
      properties: {
        goalId: { type: "string", description: "The UUID of the goal to update. Provide this when you already know the goal ID from a prior list_goals or find_goal_by_title call." },
        goalSearch: { type: "string", description: "Goal name or partial name to search for when goalId is not known. The tool will resolve it automatically. E.g. 'Q2 Revenue', 'Marketing campaign', 'Hiring'." },
        content: { type: "string", description: "The text content of the update/progress note to post on the goal. Write it naturally as provided by the user." }
      },
      required: ["content"]
    },
    execute: async (params, context) => {
      if (!context.userId) {
        throw new Error("User authentication required");
      }

      let resolvedGoalId: string = params.goalId;
      let goal: any;

      if (!resolvedGoalId && params.goalSearch) {
        // Resolve goal by name/partial match (only goals accessible to this user)
        const allGoals = await storage.getGoalsByAllTeams(context.userId, context.companyId);
        // Allow short alphanumeric tokens (e.g. "Q2", "HR") in addition to longer words
        const searchTerms = params.goalSearch.toLowerCase().split(' ').filter((t: string) => t.length > 2 || /^[a-z0-9]+$/i.test(t) && t.length >= 2);

        const scored = allGoals.map((g: any) => {
          const titleLower = g.title.toLowerCase();
          const score = searchTerms.filter((t: string) => titleLower.includes(t)).length;
          return { goal: g, score };
        });

        const threshold = Math.max(1, Math.ceil(searchTerms.length / 2));
        const matches = scored
          .filter(({ score }) => score >= threshold)
          .sort((a, b) => b.score - a.score)
          .map(({ goal: g }) => g);

        if (matches.length === 0) {
          throw new Error(`No goals found matching "${params.goalSearch}". Please check the goal name or use list_goals to see all available goals.`);
        }

        if (matches.length > 1) {
          const options = matches.slice(0, 5).map((g: any) => `- "${g.title}"`).join('\n');
          throw new Error(`Multiple goals match "${params.goalSearch}". Please clarify which one by providing the exact goal title:\n${options}`);
        }

        resolvedGoalId = matches[0].id;
        console.log(`update_goal_latest_update: Resolved goal by name "${params.goalSearch}" -> "${matches[0].title}" (${resolvedGoalId})`);
      } else if (!resolvedGoalId) {
        throw new Error("Please provide either goalId or goalSearch to identify the goal to update.");
      }

      // Always fetch full goal details for authorization and return data
      // This ensures consistent access-control regardless of resolution path
      const goalWithDetails = await storage.getGoalWithDetails(resolvedGoalId, context.companyId);
      if (!goalWithDetails) {
        throw new Error(`Goal not found. Please use goalSearch to find the goal by name instead.`);
      }
      goal = goalWithDetails;

      // Enforce the same authorization as POST /api/goals/:goalId/updates:
      // user must be the goal's assignee (owner) OR a member of at least one goal team
      const isGoalOwner = goal.goal?.assigneeId === context.userId;
      const goalTeams = goal.teams || [];
      const userTeams = await storage.getUserTeams(context.userId, context.companyId);
      const userTeamIds = new Set(userTeams.map((t: any) => t.id));
      const hasTeamAccess = goalTeams.some((team: any) => userTeamIds.has(team.id));

      if (!isGoalOwner && !hasTeamAccess) {
        throw new Error(`Access denied. You must be the goal owner or a member of at least one of the goal's teams to post an update.`);
      }

      const trimmedContent = (params.content || '').trim();
      if (!trimmedContent) {
        throw new Error("Update content cannot be empty. Please provide the progress note or status update text.");
      }

      const update = await storage.createGoalUpdate({
        goalId: resolvedGoalId,
        content: trimmedContent,
        createdById: context.userId,
      });

      // Broadcast cache invalidation so the UI refreshes automatically
      webSocketBroadcaster.broadcastCacheInvalidation(context.companyId, [
        `/api/goals/${resolvedGoalId}/updates`,
        `/api/goals/${resolvedGoalId}/updates/latest`,
        `/api/users/${context.userId}/goals`,
        `/api/goals`,
      ], {
        userId: context.userId,
        action: 'create',
        entityType: 'goal_update',
        entityId: update.id
      });

      const goalTitle = goal.goal?.title || goal.title || '';
      console.log(`update_goal_latest_update: Posted update to goal "${goalTitle}" (${resolvedGoalId})`);
      return {
        id: update.id,
        goalId: resolvedGoalId,
        goalTitle,
        content: update.content,
        createdAt: update.createdAt,
      };
    }
  },
  
  // Todos - Read/Write
  {
    name: "list_todos",
    description: "LIST ALL TODOS - MANDATORY before updating todos. Use this to find todo IDs by title or see all todos. Can query ANY user's todos by name (e.g., 'What are Wisdom's todos' or 'Show me Cory's todo list'). Always call this first when user asks to update, complete, or change a todo. Use filter parameter to narrow results by date.",
    parameters: {
      type: "object",
      properties: {
        teamId: { type: "string", description: "Optional team ID or team name to filter todos. You can use team names like 'leadership', 'development', etc." },
        assigneeId: { type: "string", description: "Optional assignee ID, username, or full name to filter todos. Can be any team member's name (e.g., 'Wisdom', 'Cory', 'John Smith') to see their todos." },
        filter: { type: "string", enum: ["all", "due_today", "overdue", "upcoming", "no_due_date"], description: "Filter todos by date status. 'due_today' = todos due today OR overdue (past due and still open) - USE THIS when user asks about today's tasks/schedule. 'overdue' = only past-due open todos. 'upcoming' = todos due in the future. 'no_due_date' = todos without a due date. 'all' = no date filter (default)." }
      }
    },
    execute: async (params, context) => {
      let todos: any[];
      
      if (params.teamId) {
        let teamId = params.teamId;
        if (!params.teamId.match(/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i)) {
          const teams = await storage.getTeamsByCompany(context.companyId, context.userId);
          const teamByName = teams.find((t: any) => t.name.toLowerCase() === params.teamId.toLowerCase());
          if (teamByName) {
            teamId = teamByName.id;
            console.log(`list_todos: Found team by name "${params.teamId}" -> ${teamId} for user ${context.userId}`);
          } else {
            console.log(`list_todos: No team found with name "${params.teamId}" for user ${context.userId}`);
            return [];
          }
        }
        todos = await storage.getTodosByTeam(teamId);
      } else if (params.assigneeId) {
        let assigneeId = params.assigneeId;
        if (!params.assigneeId.match(/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i)) {
          const users = await storage.getUsersByCompany(context.companyId);
          const searchTerm = params.assigneeId.toLowerCase().trim();
          
          let userByName = users.find((u: any) => 
            u.name?.toLowerCase() === searchTerm ||
            u.username?.toLowerCase() === searchTerm
          );
          
          if (!userByName) {
            userByName = users.find((u: any) => {
              const firstName = u.name?.split(' ')[0]?.toLowerCase();
              return firstName === searchTerm;
            });
          }
          
          if (!userByName) {
            userByName = users.find((u: any) => {
              const nameParts = u.name?.split(' ') || [];
              const lastName = nameParts[nameParts.length - 1]?.toLowerCase();
              return lastName === searchTerm;
            });
          }
          
          if (!userByName) {
            const partialMatches = users.filter((u: any) => 
              u.name?.toLowerCase().includes(searchTerm) ||
              u.username?.toLowerCase().includes(searchTerm)
            );
            if (partialMatches.length === 1) {
              userByName = partialMatches[0];
            }
          }
          
          if (userByName) {
            assigneeId = userByName.id;
            console.log(`list_todos: Found user by name "${params.assigneeId}" -> ${assigneeId} (${userByName.name})`);
          } else {
            console.log(`list_todos: No user found with name "${params.assigneeId}"`);
            return [];
          }
        }
        todos = await storage.getUserTodos(assigneeId, context.companyId);
      } else {
        todos = await storage.getUserTodos(context.userId, context.companyId);
      }
      
      console.log(`list_todos: Retrieved ${todos.length} todos for company ${context.companyId}`);

      if (params.filter && params.filter !== 'all') {
        const tz = context.userTimezone || 'UTC';
        const nowInUserTz = new Date(new Date().toLocaleString('en-US', { timeZone: tz }));
        const todayStr = nowInUserTz.toISOString().split('T')[0];
        const todayStart = new Date(todayStr + 'T00:00:00');
        const todayEnd = new Date(todayStr + 'T23:59:59.999');

        todos = todos.filter((todo: any) => {
          if (todo.status === 'completed') return false;
          
          if (params.filter === 'no_due_date') {
            return !todo.dueDate;
          }
          
          if (!todo.dueDate) return false;
          const dueDate = new Date(todo.dueDate);
          
          switch (params.filter) {
            case 'due_today':
              return dueDate <= todayEnd;
            case 'overdue':
              return dueDate < todayStart;
            case 'upcoming':
              return dueDate > todayEnd;
            default:
              return true;
          }
        });
        
        console.log(`list_todos: Filtered by "${params.filter}" (tz: ${tz}, today: ${todayStr}): ${todos.length} results`);
      }

      return todos;
    }
  },
  
  {
    name: "create_todo",
    description: "CREATE A TODO TASK - MANDATORY TOOL. Use this tool whenever user says 'create', 'add', 'make', or 'new' followed by 'todo', 'task', or similar. DO NOT respond with text - CALL THIS TOOL. IMPORTANT: If the user did NOT specify which team, you MUST ask them which team before calling this tool. Do NOT guess or default to any team.",
    parameters: {
      type: "object",
      properties: {
        title: { type: "string", description: "Todo title" },
        description: { type: "string", description: "Todo description" },
        teamId: { type: "string", description: "REQUIRED: Team ID or team name for the todo. You can use team names like 'leadership', 'development', etc. If user didn't specify, ASK them first - do not call this tool without a team." },
        assigneeId: { type: "string", description: "User ID, first name, full name, or username of the person to assign to. Examples: 'Wisdom', 'John Smith', 'jsmith'. If not specified, assigns to the current user." },
        dueDate: { type: "string", description: "Due date and time in ISO format (YYYY-MM-DDTHH:MM:SS). IMPORTANT: Use the user's local timezone when parsing times - if user says '9:15 AM', format as '2025-10-27T09:15:00' (not UTC). The system will interpret this as local time." },
        priority: { type: "string", enum: ["1", "2", "3", "4", "5"], description: "Priority: 5=Critical/Highest, 4=High, 3=Medium, 2=Low, 1=Lowest" },
        goalId: { type: "string", description: "Goal ID to link this todo to a specific goal - use list_goals to find goal IDs. This creates a relationship between the todo and goal for better organization." },
        recurrenceType: { type: "string", enum: ["none", "daily", "weekly", "monthly", "yearly"] }
      },
      required: ["title"]
    },
    execute: async (params, context) => {
      if (!context.userId) {
        console.error("create_todo: Missing userId in context");
        throw new Error("User authentication required");
      }

      let teamId = params.teamId;
      // Always get user's teams to ensure we use valid team IDs
      const userTeams = await storage.getUserTeams(context.userId);
      if (!userTeams || userTeams.length === 0) {
        console.error(`create_todo: No teams available for user ${context.userId}`);
        throw new Error("No team available for user");
      }
      
      // If no teamId provided or if it's a placeholder/invalid ID, try to find team by name or prompt for selection
      if (!teamId || teamId === "your_team_id" || teamId.startsWith("team_") || !userTeams.find(t => t.id === teamId)) {
        // If teamId looks like a team name (not a UUID), try to find it by name using improved resolution
        if (teamId && !teamId.includes("-") && teamId !== "your_team_id") {
          const teamByName = resolveTeamByName(teamId, userTeams);
          if (teamByName) {
            teamId = teamByName.id;
            console.log(`create_todo: Found team by name "${params.teamId}" -> ${teamByName.id} for user ${context.userId}`);
          } else {
            // Team name not found or ambiguous - return error with available teams
            const teamOptions = formatTeamOptions(userTeams);
            throw new Error(`Team "${params.teamId}" not found or ambiguous. ${promptTeamSelection(teamOptions, " for this todo")}`);
          }
        } else {
          // No team specified - return error with available teams
          const teamOptions = formatTeamOptions(userTeams);
          throw new Error(promptTeamSelection(teamOptions, " for this todo"));
        }
      }

      try {
        const validatedAssigneeId = await validateAssigneeId(params.assigneeId, context.userId, context.companyId, storage);
        
        // Parse dueDate with timezone awareness
        // The OpenAI API sends times in user's timezone but formatted as ISO strings
        // We convert from user's timezone to UTC for database storage
        const userTimezone = context.userTimezone || 'UTC';
        const dueDate = params.dueDate ? parseDateWithTimezone(params.dueDate, userTimezone) : null;
        
        const todo = await storage.createTodo({
          title: params.title,
          description: params.description,
          teamId: teamId,
          assigneeId: validatedAssigneeId,
          createdBy: context.userId,
          dueDate: dueDate,
          priority: params.priority || "3",
          goalId: params.goalId,
          recurrenceType: params.recurrenceType || "none"
        });
        
        // Create todo activity for creation (matching UI behavior)
        try {
          await storage.createTodoActivity({
            todoId: todo.id,
            userId: context.userId,
            action: 'created',
            changes: JSON.stringify({ created: true, via: 'voice_assistant' })
          });
        } catch (activityError) {
          console.error('Failed to create todo activity:', activityError);
        }
        
        // Create team activity entry for todo creation (matching UI behavior)
        try {
          await storage.createTeamActivity({
            teamId: teamId,
            userId: context.userId,
            action: 'created_todo',
            entityType: 'todo',
            entityId: todo.id,
            entityTitle: todo.title,
            details: todo.description || undefined,
          });
        } catch (activityError) {
          console.error('Failed to create activity entry:', activityError);
        }
        
        // Send notification and email if todo is assigned to someone else
        if (validatedAssigneeId && validatedAssigneeId !== context.userId) {
          console.log(`🤖 AI created todo assigned to different user (${validatedAssigneeId}), sending notification...`);
          try {
            const creator = await storage.getUser(context.userId);
            if (creator) {
              const { notifyTodoAssignment } = await import('./email');
              await notifyTodoAssignment(
                validatedAssigneeId,
                todo.id,
                todo.title,
                `AI Assistant (via ${creator.name})`, // Show it came from AI but mention the requester
                teamId,
                context.companyId,
                todo.dueDate?.toISOString(),
                false, // isReassignment
                storage
              );
            } else {
              console.log(`⚠️ Could not send AI assignment notification - creator not found`);
            }
          } catch (emailError) {
            console.error('❌ Failed to send AI todo assignment notification:', emailError);
            // Don't fail the todo creation if notification fails
          }
        } else {
          console.log(`ℹ️ No AI assignment email notification needed - todo assigned to requester or no assignee`);
        }
        
        // Broadcast cache invalidation for todo-related data
        webSocketBroadcaster.broadcastCacheInvalidation(context.companyId, [
          `/api/users/${context.userId}/todos`,
          `/api/users/${validatedAssigneeId}/todos`,
          `/api/teams/${teamId}/todos`,
          `/api/dashboard/team-todos`,
          `/api/dashboard/stats`,
          `/api/dashboard/stats/${teamId}`,
          `/api/dashboard/teammates`,
          ...(params.goalId ? [`/api/goals/${params.goalId}/details`] : [])
        ], {
          userId: context.userId,
          action: 'create',
          entityType: 'todo',
          entityId: todo.id
        });
        
        console.log(`create_todo: Successfully created todo "${params.title}" and broadcasted cache invalidation`);
        return todo;
      } catch (error) {
        console.error("create_todo: Error creating todo:", error);
        throw error;
      }
    }
  },

  {
    name: "find_and_close_todo",
    description: "FIND AND CLOSE TODO IN ONE OPERATION - Use this when user asks to close/complete/mark done a todo by name. This tool finds the todo by title and closes it automatically, solving the common issue where only list_todos is called but update_todo is not.",
    parameters: {
      type: "object",
      properties: {
        todoTitle: { type: "string", description: "The title or partial title of the todo to find and close" }
      },
      required: ["todoTitle"]
    },
    execute: async (params, context) => {
      try {
        console.log(`🔍 find_and_close_todo: Searching for "${params.todoTitle}" for user ${context.userId}`);
        
        // Get all user todos
        const todos = await storage.getUserTodos(context.userId, context.companyId);
        console.log(`🔍 find_and_close_todo: Found ${todos.length} total todos`);
        
        // Log open todos for debugging
        const openTodos = todos.filter((todo: any) => todo.status !== 'completed');
        console.log(`🔍 find_and_close_todo: Open todos:`, openTodos.map((t: any) => `"${t.title}" (${t.status})`));
        
        // Find todo by partial title match (case insensitive)
        const searchTerm = params.todoTitle.toLowerCase();
        console.log(`🔍 find_and_close_todo: Searching for todos containing: "${searchTerm}"`);
        
        const todoToClose = todos.find((todo: any) => 
          todo.title.toLowerCase().includes(searchTerm) && 
          todo.status !== 'completed'
        );
        
        if (!todoToClose) {
          console.log(`❌ find_and_close_todo: No open todo found with title containing: "${params.todoTitle}"`);
          throw new Error(`No open todo found with title containing: "${params.todoTitle}"`);
        }
        
        console.log(`✅ find_and_close_todo: Found todo to close: "${todoToClose.title}" (ID: ${todoToClose.id})`);
        
        // Close the todo
        const result = await storage.updateTodo(todoToClose.id, { status: "completed" });
        console.log(`✅ find_and_close_todo: Successfully closed todo: "${todoToClose.title}"`);
        
        return {
          success: true,
          message: `Successfully closed todo: "${todoToClose.title}"`,
          todo: { ...todoToClose, status: "completed" },
          title: todoToClose.title
        };
      } catch (error) {
        console.log(`❌ find_and_close_todo: Error:`, error);
        return {
          success: false,
          error: error instanceof Error ? error.message : 'Unknown error occurred',
          title: 'Error'
        };
      }
    }
  },
  
  {
    name: "find_and_update_todo",
    description: "FIND AND UPDATE TODO IN ONE OPERATION - Use this when user asks to update a todo by name (change due date, priority, status, assignee, etc). This tool finds the todo by title and updates it automatically. PREFERRED over update_todo for voice commands since it doesn't require knowing the todo ID.",
    parameters: {
      type: "object",
      properties: {
        todoTitle: { type: "string", description: "The title or partial title of the todo to find and update" },
        updates: {
          type: "object",
          properties: {
            title: { type: "string", description: "New title for the todo" },
            description: { type: "string", description: "New description for the todo" },
            status: { type: "string", enum: ["not_started", "in_progress", "completed", "on_hold", "blocked"], description: "Todo status" },
            priority: { type: "string", enum: ["1", "2", "3", "4", "5"], description: "Priority: 5=Critical, 4=High, 3=Medium, 2=Low, 1=Lowest" },
            dueDate: { type: "string", description: "Due date and time in ISO format (YYYY-MM-DDTHH:MM:SS). Use the user's local timezone. Set to 'null' to remove." }
          }
        }
      },
      required: ["todoTitle", "updates"]
    },
    execute: async (params, context) => {
      try {
        console.log(`🔍 find_and_update_todo: Searching for "${params.todoTitle}" for user ${context.userId}`);
        
        const todos = await storage.getUserTodos(context.userId, context.companyId);
        const searchTerm = params.todoTitle.toLowerCase();
        
        // First try exact match
        let todoToUpdate = todos.find((todo: any) => 
          todo.title.toLowerCase() === searchTerm
        );
        
        // If no exact match, try partial match
        if (!todoToUpdate) {
          const partialMatches = todos.filter((todo: any) => 
            todo.title.toLowerCase().includes(searchTerm)
          );
          
          if (partialMatches.length === 1) {
            todoToUpdate = partialMatches[0];
          } else if (partialMatches.length > 1) {
            // Return list of matches for disambiguation
            return {
              success: false,
              error: `Found ${partialMatches.length} todos matching "${params.todoTitle}". Please be more specific.`,
              matches: partialMatches.map((t: any) => ({ id: t.id, title: t.title, status: t.status }))
            };
          }
        }
        
        if (!todoToUpdate) {
          console.log(`❌ find_and_update_todo: No todo found matching: "${params.todoTitle}"`);
          return {
            success: false,
            error: `No todo found matching: "${params.todoTitle}"`
          };
        }
        
        console.log(`✅ find_and_update_todo: Found todo: "${todoToUpdate.title}" (ID: ${todoToUpdate.id})`);
        
        // Process updates
        const updates = { ...params.updates };
        const userTimezone = context.userTimezone || 'UTC';
        
        // Convert dueDate string to Date object if provided
        if (updates.dueDate) {
          if (updates.dueDate === "null" || updates.dueDate === null) {
            updates.dueDate = null;
          } else {
            updates.dueDate = parseDateWithTimezone(updates.dueDate, userTimezone);
          }
        }
        
        const updatedTodo = await storage.updateTodo(todoToUpdate.id, updates);
        
        // Broadcast cache invalidation
        const teamId = todoToUpdate.teamId;
        webSocketBroadcaster.broadcastCacheInvalidation(context.companyId, [
          `/api/users/${context.userId}/todos`,
          `/api/teams/${teamId}/todos`,
          `/api/dashboard/team-todos`,
          `/api/dashboard/stats`
        ], {
          action: 'update',
          entityType: 'todo',
          entityId: todoToUpdate.id,
          userId: context.userId
        });
        
        console.log(`✅ find_and_update_todo: Successfully updated todo "${todoToUpdate.title}"`);
        
        return {
          success: true,
          message: `Successfully updated todo: "${todoToUpdate.title}"`,
          todo: updatedTodo,
          updatedFields: Object.keys(params.updates)
        };
      } catch (error) {
        console.log(`❌ find_and_update_todo: Error:`, error);
        return {
          success: false,
          error: error instanceof Error ? error.message : 'Unknown error occurred'
        };
      }
    }
  },

  {
    name: "update_todo",
    description: "UPDATE TODO BY ID - Use this when you already have the todo UUID. For voice commands where user mentions todo by name, prefer find_and_update_todo instead.",
    parameters: {
      type: "object",
      properties: {
        todoId: { type: "string", description: "Todo ID to update" },
        updates: {
          type: "object",
          properties: {
            title: { type: "string", description: "New title for the todo" },
            description: { type: "string", description: "New description for the todo" },
            status: { type: "string", enum: ["not_started", "in_progress", "completed", "on_hold", "blocked"], description: "Todo status: not_started, in_progress, completed, on_hold, blocked" },
            priority: { type: "string", enum: ["1", "2", "3", "4", "5"], description: "Priority level: 5=Critical/Highest, 4=High, 3=Medium, 2=Low, 1=Lowest" },
            assigneeId: { type: "string", description: "User ID, first name, full name, or username of the person to assign to. Examples: 'Wisdom', 'John Smith', 'jsmith'." },
            goalId: { type: "string", description: "Goal ID to link this todo to a goal - use list_goals to find goal IDs, or null to unlink from current goal" },
            dueDate: { type: "string", description: "Due date and time in ISO format (YYYY-MM-DDTHH:MM:SS). IMPORTANT: Use the user's local timezone when parsing times. The system will interpret this as local time. Set to null to remove due date." }
          }
        }
      },
      required: ["todoId", "updates"]
    },
    execute: async (params, context) => {
      // Get todo details before update for cache invalidation
      const allTodos = await storage.getUserTodos(context.userId, context.companyId);
      const todo = allTodos.find((t: any) => t.id === params.todoId);
      
      if (!todo) {
        throw new Error("Todo not found or access denied");
      }
      
      // Process the updates to handle date conversion with timezone awareness
      const updates = { ...params.updates };
      const userTimezone = context.userTimezone || 'UTC';
      
      // Convert dueDate string to Date object if provided, with timezone support
      if (updates.dueDate) {
        if (updates.dueDate === "null" || updates.dueDate === null) {
          updates.dueDate = null;
        } else {
          updates.dueDate = parseDateWithTimezone(updates.dueDate, userTimezone);
        }
      }
      
      const updatedTodo = await storage.updateTodo(params.todoId, updates);
      
      // Broadcast cache invalidation for todo-related data
      const assigneeId = updates.assigneeId || todo.assigneeId;
      const teamId = todo.teamId;
      const cacheKeys = [
        `/api/users/${context.userId}/todos`,
        `/api/users/${assigneeId}/todos`,
        `/api/teams/${teamId}/todos`,
        `/api/dashboard/team-todos`,
        `/api/dashboard/stats`,
        `/api/dashboard/stats/${teamId}`,
        `/api/dashboard/teammates`,
        ...(todo.goalId ? [`/api/goals/${todo.goalId}/details`] : []),
        ...(updates.goalId ? [`/api/goals/${updates.goalId}/details`] : [])
      ];
      
      await webSocketBroadcaster.broadcastCacheInvalidation(context.companyId, cacheKeys, {
        action: 'update',
        entityType: 'todo',
        entityId: params.todoId,
        userId: context.userId
      });
      
      console.log(`update_todo: Successfully updated todo "${todo.title}" and broadcasted cache invalidation`);
      return updatedTodo;
    }
  },
  
  // Issues - Read/Write
  {
    name: "list_issues",
    description: "LIST ALL ISSUES - Use this to see existing issues before creating or updating issues. Shows issue IDs needed for updates. Can filter by team or show all user issues.",
    parameters: {
      type: "object",
      properties: {
        teamId: { type: "string", description: "Optional team ID to filter issues - if not provided, shows issues from all user's teams" }
      }
    },
    execute: async (params, context) => {
      if (params.teamId) {
        return await storage.getIssuesByTeam(params.teamId);
      }
      // Get issues from all user teams
      const teams = await storage.getUserTeams(context.userId);
      const allIssues = [];
      for (const team of teams) {
        const teamIssues = await storage.getIssuesByTeam(team.id);
        allIssues.push(...teamIssues);
      }
      return allIssues;
    }
  },
  
  {
    name: "create_issue",
    description: "CREATE A NEW ISSUE - Use when user wants to create/add/report a bug, problem, or issue. Issues track problems that need resolution. IMPORTANT: If the user did NOT specify which team, you MUST ask them which team before calling this tool. Do NOT guess or default to any team.",
    parameters: {
      type: "object",
      properties: {
        title: { type: "string", description: "Issue title - be specific about the problem" },
        description: { type: "string", description: "Detailed description of the issue, steps to reproduce, or impact" },
        teamId: { type: "string", description: "Team ID for the issue - use list_teams to find team IDs or use team names like 'leadership', 'development', etc." },
        priority: { type: "string", enum: ["1", "2", "3", "4", "5"], description: "Priority level: 5=Critical/Highest, 4=High, 3=Medium, 2=Low, 1=Lowest" },
        assigneeId: { type: "string", description: "User ID, first name, full name, or username of the person to assign to. Examples: 'Wisdom', 'John Smith', 'jsmith'. If not specified, assigns to the current user." },
        issueType: { type: "string", enum: ["short_term", "long_term"], description: "Issue type: short_term for immediate fixes, long_term for complex issues requiring extended work. Default is short_term." },
        goalId: { type: "string", description: "Goal ID to link this issue to a specific goal - use list_goals to find goal IDs. This creates a relationship between the issue and goal for better organization." }
      },
      required: ["title"]
    },
    execute: async (params, context) => {
      if (!context.userId) {
        console.error("create_issue: Missing userId in context");
        throw new Error("User authentication required");
      }

      let teamId = params.teamId;
      // Always get user's teams to ensure we use valid team IDs
      const userTeams = await storage.getUserTeams(context.userId);
      if (!userTeams || userTeams.length === 0) {
        console.error(`create_issue: No teams available for user ${context.userId}`);
        throw new Error("No team available for user");
      }
      
      // If no teamId provided or if it's a placeholder/invalid ID, try to find team by name or use user's first team
      if (!teamId || teamId === "your_team_id" || teamId.startsWith("team_") || !userTeams.find(t => t.id === teamId)) {
        // If teamId looks like a team name (not a UUID), try to find it by name using improved resolution
        if (teamId && !teamId.includes("-") && teamId !== "your_team_id") {
          const teamByName = resolveTeamByName(teamId, userTeams);
          if (teamByName) {
            teamId = teamByName.id;
            console.log(`create_issue: Found team by name "${params.teamId}" -> ${teamByName.id} for user ${context.userId}`);
          } else {
            // Team name not found or multiple matches - return error with available teams
            const teamOptions = formatTeamOptions(userTeams);
            throw new Error(`Team "${params.teamId}" not found or ambiguous. ${promptTeamSelection(teamOptions, " for this issue")}`);
          }
        } else {
          // No team specified - return error with available teams  
          const teamOptions = formatTeamOptions(userTeams);
          throw new Error(promptTeamSelection(teamOptions, " for this issue"));
        }
      }

      const validatedAssigneeId = await validateAssigneeId(params.assigneeId, context.userId, context.companyId, storage);
      
      const issue = await storage.createIssue({
        title: params.title,
        description: params.description,
        teamId: teamId,
        priority: params.priority || "3",
        assigneeId: validatedAssigneeId,
        reporterId: context.userId,
        issueType: params.issueType || "short_term",
        goalId: params.goalId
      });

      try {
        await storage.addIssueRaciAssignment(issue.id, context.userId, 'informed');
      } catch (raciError) {
        console.error('Failed to auto-add issue creator as Informed:', raciError);
      }

      try {
        const { notifyTeamOnIssueCreated } = await import('./issue-notifications');
        const creator = await storage.getUser(context.userId);
        await notifyTeamOnIssueCreated(issue, {
          id: context.userId,
          name: (creator as any)?.name,
          username: (creator as any)?.username,
          companyId: context.companyId,
        });
      } catch (notifyError) {
        console.error('Failed to notify team on AI issue creation:', notifyError);
      }

      // Broadcast cache invalidation for issue-related data
      const cacheKeys = [
        `/api/issues`,
        `/api/teams/${teamId}/issues`,
        `/api/teams/${teamId}/received-issues`,
        `/api/teams/${teamId}/delegated-issues`,
        `/api/users/assigned-issues`,
        `/api/dashboard/stats`,
        `/api/dashboard/stats/${teamId}`,
        ...(params.goalId ? [`/api/goals/${params.goalId}/details`] : [])
      ];
      
      await webSocketBroadcaster.broadcastCacheInvalidation(context.companyId, cacheKeys, {
        action: 'create',
        entityType: 'issue',
        entityId: issue.id,
        userId: context.userId
      });
      
      console.log(`create_issue: Successfully created issue "${params.title}" and broadcasted cache invalidation`);
      return issue;
    }
  },
  
  {
    name: "update_issue",
    description: "Update an existing issue",
    parameters: {
      type: "object",
      properties: {
        issueId: { type: "string", description: "Issue ID to update" },
        updates: {
          type: "object",
          properties: {
            title: { type: "string" },
            description: { type: "string" },
            status: { type: "string", enum: ["open", "in_progress", "resolved", "cancelled"] },
            priority: { type: "string", enum: ["1", "2", "3", "4", "5"] },
            assigneeId: { type: "string" }
          }
        }
      },
      required: ["issueId", "updates"]
    },
    execute: async (params, context) => {
      // Get issue details before update for cache invalidation
      const teams = await storage.getUserTeams(context.userId);
      const allIssues = [];
      for (const team of teams) {
        const teamIssues = await storage.getIssuesByTeam(team.id);
        allIssues.push(...teamIssues);
      }
      const issue = allIssues.find((i: any) => i.id === params.issueId);
      
      if (!issue) {
        throw new Error("Issue not found or access denied");
      }
      
      const updatedIssue = await storage.updateIssue(params.issueId, params.updates);
      
      // Broadcast cache invalidation for issue-related data
      const cacheKeys = [
        `/api/issues`,
        `/api/teams/${issue.teamId}/issues`,
        `/api/teams/${issue.teamId}/received-issues`,
        `/api/teams/${issue.teamId}/delegated-issues`,
        `/api/users/assigned-issues`,
        `/api/dashboard/stats`,
        `/api/dashboard/stats/${issue.teamId}`,
        ...(issue.goalId ? [`/api/goals/${issue.goalId}/details`] : [])
      ];
      
      await webSocketBroadcaster.broadcastCacheInvalidation(context.companyId, cacheKeys, {
        action: 'update',
        entityType: 'issue',
        entityId: params.issueId,
        userId: context.userId
      });
      
      console.log(`update_issue: Successfully updated issue "${issue.title}" and broadcasted cache invalidation`);
      return updatedIssue;
    }
  },

  {
    name: "get_issue_raci",
    description: "GET RACI ASSIGNMENTS FOR AN ISSUE - Lists who is Responsible, Accountable, Consulted, and Informed on a specific issue. Use this when the user asks 'who is on issue X?', 'who is accountable for this issue?', or before adding/removing RACI assignments so you can show the current state.",
    parameters: {
      type: "object",
      properties: {
        issueId: { type: "string", description: "Issue ID to fetch RACI assignments for" }
      },
      required: ["issueId"]
    },
    execute: async (params, context) => {
      const teams = await storage.getUserTeams(context.userId);
      const teamIds = new Set(teams.map((t: any) => t.id));
      const issue = await storage.getIssue(params.issueId);
      if (!issue || !teamIds.has(issue.teamId)) {
        throw new Error("Issue not found or access denied");
      }
      const assignments = await storage.getIssueRaciAssignments(params.issueId);
      return {
        issueId: issue.id,
        title: issue.title,
        assignments: assignments.map((a: any) => ({
          id: a.id,
          role: a.role,
          userId: a.userId,
          userName: a.user?.name || null,
        })),
      };
    }
  },

  {
    name: "add_issue_raci",
    description: "ADD A RACI ASSIGNMENT TO AN ISSUE - Assigns a person to be Responsible, Accountable, Consulted, or Informed on an issue. Use when the user says things like 'make Sarah accountable for issue X' or 'add John as consulted on this issue'. The assignee can be a user ID, full name, first name, or username.",
    parameters: {
      type: "object",
      properties: {
        issueId: { type: "string", description: "Issue ID to add the RACI assignment to" },
        assigneeId: { type: "string", description: "User ID, first name, full name, or username of the person to assign. Examples: 'Wisdom', 'John Smith', 'jsmith'." },
        role: { type: "string", enum: ["responsible", "accountable", "consulted", "informed"], description: "RACI role to assign" }
      },
      required: ["issueId", "assigneeId", "role"]
    },
    execute: async (params, context) => {
      const teams = await storage.getUserTeams(context.userId);
      const teamIds = new Set(teams.map((t: any) => t.id));
      const issue = await storage.getIssue(params.issueId);
      if (!issue || !teamIds.has(issue.teamId)) {
        throw new Error("Issue not found or access denied");
      }

      const resolvedUserId = await validateAssigneeId(params.assigneeId, context.userId, context.companyId, storage);

      const result = await storage.addIssueRaciAssignment(params.issueId, resolvedUserId, params.role);

      await webSocketBroadcaster.broadcastCacheInvalidation(context.companyId, [
        `/api/issues`,
        `/api/issues/${params.issueId}`,
        `/api/issues/${params.issueId}/raci`,
        `/api/teams/${issue.teamId}/issues`,
      ], {
        action: 'update',
        entityType: 'issue_raci',
        entityId: params.issueId,
        userId: context.userId
      });

      if (!result) {
        return {
          success: true,
          alreadyAssigned: true,
          issueId: params.issueId,
          userId: resolvedUserId,
          role: params.role,
          message: `User already assigned as ${params.role} on this issue.`
        };
      }

      return {
        success: true,
        assignment: result,
        issueId: params.issueId,
        userId: resolvedUserId,
        role: params.role,
      };
    }
  },

  {
    name: "remove_issue_raci",
    description: "REMOVE A RACI ASSIGNMENT FROM AN ISSUE - Removes a person from a RACI role on an issue. Use when the user says 'remove Sarah from issue X' or 'take John off accountable for this issue'. Call get_issue_raci first to find the assignment ID if needed.",
    parameters: {
      type: "object",
      properties: {
        issueId: { type: "string", description: "Issue ID the assignment belongs to" },
        assignmentId: { type: "string", description: "Specific RACI assignment ID to remove. If not provided, you must also supply assigneeId (and optionally role) and the tool will look it up." },
        assigneeId: { type: "string", description: "Optional - user ID, first name, full name, or username to remove. Used when assignmentId is not provided." },
        role: { type: "string", enum: ["responsible", "accountable", "consulted", "informed"], description: "Optional - if provided alongside assigneeId, only the assignment for that role is removed." }
      },
      required: ["issueId"]
    },
    execute: async (params, context) => {
      const teams = await storage.getUserTeams(context.userId);
      const teamIds = new Set(teams.map((t: any) => t.id));
      const issue = await storage.getIssue(params.issueId);
      if (!issue || !teamIds.has(issue.teamId)) {
        throw new Error("Issue not found or access denied");
      }

      const existing = await storage.getIssueRaciAssignments(params.issueId);

      let toRemove: any[] = [];
      if (params.assignmentId) {
        const match = existing.find((a: any) => a.id === params.assignmentId);
        if (!match) {
          throw new Error("RACI assignment not found on this issue");
        }
        toRemove = [match];
      } else if (params.assigneeId) {
        const resolvedUserId = await validateAssigneeId(params.assigneeId, context.userId, context.companyId, storage);
        toRemove = existing.filter((a: any) => a.userId === resolvedUserId && (!params.role || a.role === params.role));
        if (toRemove.length === 0) {
          throw new Error(`No matching RACI assignment found for that user${params.role ? ` with role ${params.role}` : ''}`);
        }
      } else {
        throw new Error("Provide either assignmentId or assigneeId to remove a RACI assignment");
      }

      for (const a of toRemove) {
        await storage.removeIssueRaciAssignment(params.issueId, a.id);
      }

      await webSocketBroadcaster.broadcastCacheInvalidation(context.companyId, [
        `/api/issues`,
        `/api/issues/${params.issueId}`,
        `/api/issues/${params.issueId}/raci`,
        `/api/teams/${issue.teamId}/issues`,
      ], {
        action: 'update',
        entityType: 'issue_raci',
        entityId: params.issueId,
        userId: context.userId
      });

      return {
        success: true,
        issueId: params.issueId,
        removed: toRemove.map((a: any) => ({ id: a.id, userId: a.userId, role: a.role })),
      };
    }
  },

  // Headlines - Read/Write
  {
    name: "list_headlines",
    description: "LIST ALL HEADLINES - Use this to see existing team announcements, news, and important updates. Headlines are team-wide announcements or status updates.",
    parameters: {
      type: "object",
      properties: {
        includeArchived: { type: "boolean", description: "Include archived/old headlines in the results" }
      }
    },
    execute: async (params, context) => {
      const teams = await storage.getUserTeams(context.userId);
      const teamIds = teams.map(t => t.id);
      return await storage.getHeadlines(teamIds, params.includeArchived);
    }
  },
  
  {
    name: "create_headline",
    description: "CREATE A NEW HEADLINE - Use when user wants to create/add/make a team announcement, news update, or important message. Headlines are visible to all team members. If user doesn't specify team, call list_teams first to show options.",
    parameters: {
      type: "object",
      properties: {
        content: { type: "string", description: "Headline content/message - the main announcement or news" },
        teamId: { type: "string", description: "Team ID for the headline - use list_teams to find team IDs or use team names like 'leadership', 'development', etc." },
        priority: { type: "string", enum: ["good", "neutral", "bad"], description: "Priority/tone of the headline: good=positive news, neutral=general info, bad=urgent/negative" }
      },
      required: ["content"]
    },
    execute: async (params, context) => {
      if (!context.userId) {
        console.error("create_headline: Missing userId in context");
        throw new Error("User authentication required");
      }

      let teamId = params.teamId;
      // Always get user's teams to ensure we use valid team IDs
      const userTeams = await storage.getUserTeams(context.userId);
      if (!userTeams || userTeams.length === 0) {
        console.error(`create_headline: No teams available for user ${context.userId}`);
        throw new Error("No team available for user");
      }
      
      // If no teamId provided or if it's a placeholder/invalid ID, try to find team by name or use user's first team
      if (!teamId || teamId === "your_team_id" || teamId.startsWith("team_") || !userTeams.find(t => t.id === teamId)) {
        // If teamId looks like a team name (not a UUID), try to find it by name
        if (teamId && !teamId.includes("-") && teamId !== "your_team_id") {
          const teamByName = userTeams.find(t => t.name.toLowerCase().includes(teamId.toLowerCase()));
          if (teamByName) {
            teamId = teamByName.id;
            console.log(`create_headline: Found team by name "${teamId}" -> ${teamByName.id} for user ${context.userId}`);
          } else {
            // Team name not found - return error with available teams
            const teamOptions = formatTeamOptions(userTeams);
            throw new Error(`Team "${params.teamId}" not found. ${promptTeamSelection(teamOptions, " for this headline")}`);
          }
        } else {
          // No team specified - return error with available teams  
          const teamOptions = formatTeamOptions(userTeams);
          throw new Error(promptTeamSelection(teamOptions, " for this headline"));
        }
      }

      return await storage.createHeadline({
        title: params.content,
        teamIds: [teamId],
        status: params.priority === "good" ? "active" : params.priority === "bad" ? "active" : "active",
        description: params.priority ? `Priority: ${params.priority}` : undefined
      }, context.userId);
    }
  },
  
  // Time Tracking - Read/Write
  {
    name: "start_timer",
    description: "Start tracking time for a todo",
    parameters: {
      type: "object",
      properties: {
        todoId: { type: "string", description: "Todo ID to track time for" },
        description: { type: "string", description: "Optional description of work" }
      },
      required: ["todoId"]
    },
    execute: async (params, context) => {
      return await storage.startTimer(context.userId, params.todoId, params.description);
    }
  },
  
  {
    name: "stop_timer",
    description: "Stop tracking time for a todo",
    parameters: {
      type: "object",
      properties: {
        todoId: { type: "string", description: "Todo ID to stop tracking" }
      },
      required: ["todoId"]
    },
    execute: async (params, context) => {
      return await storage.stopTimer(context.userId, params.todoId);
    }
  },
  
  {
    name: "list_time_entries",
    description: "List time entries for the user",
    parameters: {
      type: "object",
      properties: {
        startDate: { type: "string", description: "Start date in ISO format" },
        endDate: { type: "string", description: "End date in ISO format" }
      }
    },
    execute: async (params, context) => {
      return await storage.getAllTimeEntries(context.companyId, {
        userId: context.userId,
        startDate: params.startDate,
        endDate: params.endDate
      });
    }
  },
  
  // Teams - Read only (using the enhanced version above)
  
  {
    name: "get_team_members",
    description: "Get members of a specific team",
    parameters: {
      type: "object",
      properties: {
        teamId: { type: "string", description: "Team ID to get members for" }
      },
      required: ["teamId"]
    },
    execute: async (params, context) => {
      return await storage.getTeamMembers(params.teamId);
    }
  },
  
  // Directory - Read only
  {
    name: "list_company_users",
    description: "List all users in the organization with their contact information. Returns each user's name, email address, phone number (if stored), role, and timezone. Use this when asked about user contact details, email addresses, phone numbers, or when you need to find a specific person in the organization.",
    parameters: {
      type: "object",
      properties: {}
    },
    execute: async (params, context) => {
      const allUsers = await storage.getUsersByCompany(context.companyId);
      return allUsers.map(u => ({
        id: u.id,
        name: u.name,
        email: u.username,
        phoneNumber: u.phoneNumber || null,
        role: u.role,
        timezone: u.timezone || null,
        profilePhotoPath: u.profilePhotoPath || null
      }));
    }
  },
  
  {
    name: "get_user_stats",
    description: "Get statistics for a user",
    parameters: {
      type: "object",
      properties: {
        userId: { type: "string", description: "User ID to get stats for (defaults to current user)" }
      }
    },
    execute: async (params, context) => {
      const userId = params.userId || context.userId;
      return await storage.getUserStats(userId);
    }
  },
  
  // Accountability Chart - Read/Write
  {
    name: "get_org_chart",
    description: "GET ACCOUNTABILITY CHART - Get the full organizational/accountability chart for the company. Returns all seats with their titles, assigned users, parent seats (reporting relationships), and roles/responsibilities. Use this FIRST when the user wants to view, update, or add to the accountability chart so you can see the current structure.",
    parameters: {
      type: "object",
      properties: {}
    },
    execute: async (params, context) => {
      return await storage.getOrgChartSeatsByCompany(context.companyId);
    }
  },
  {
    name: "create_org_chart_seat",
    description: "CREATE A NEW SEAT ON THE ACCOUNTABILITY CHART - Creates a new seat (position) on the org chart. You MUST provide: title (seat name), and optionally parentSeatId (the seat this new seat reports to), assignedUserId (the person filling this seat). IMPORTANT: Always call get_org_chart first to find existing seat IDs for the parentSeatId, and list_company_users to find user IDs for assignedUserId.",
    parameters: {
      type: "object",
      properties: {
        title: { type: "string", description: "The name/title of the seat (e.g., 'VP of Sales', 'Marketing Manager', 'Head of Engineering')" },
        parentSeatId: { type: "string", description: "The ID of the parent seat this new seat reports to. Get this from get_org_chart results. If omitted, creates a top-level seat." },
        assignedUserId: { type: "string", description: "The user ID of the person to assign to this seat. Get this from list_company_users results." }
      },
      required: ["title"]
    },
    execute: async (params, context) => {
      if (params.parentSeatId) {
        const parentSeat = await storage.getOrgChartSeat(params.parentSeatId);
        if (!parentSeat || parentSeat.companyId !== context.companyId) {
          return { success: false, error: "Parent seat not found. Please use get_org_chart to find valid seat IDs." };
        }
      }
      const seat = await storage.createOrgChartSeat({
        title: params.title,
        parentSeatId: params.parentSeatId || null,
        assignedUserId: params.assignedUserId || null,
        companyId: context.companyId,
      });
      if (params.assignedUserId) {
        await storage.addSeatAssignment(seat.id, params.assignedUserId, true);
      }
      await webSocketBroadcaster.broadcastCacheInvalidation(context.companyId, ['/api/org-chart']);
      const updatedChart = await storage.getOrgChartSeatsByCompany(context.companyId);
      return { success: true, message: `Seat "${params.title}" created successfully.`, seat, updatedChart };
    }
  },
  {
    name: "update_org_chart_seat",
    description: "UPDATE AN EXISTING SEAT ON THE ACCOUNTABILITY CHART - Update the title or reporting relationship (parent seat) of an existing seat. Use get_org_chart first to find the seat ID.",
    parameters: {
      type: "object",
      properties: {
        seatId: { type: "string", description: "The ID of the seat to update. Get this from get_org_chart results." },
        title: { type: "string", description: "New title for the seat" },
        parentSeatId: { type: "string", description: "New parent seat ID to change the reporting relationship. Use null to make it a top-level seat." }
      },
      required: ["seatId"]
    },
    execute: async (params, context) => {
      const existingSeat = await storage.getOrgChartSeat(params.seatId);
      if (!existingSeat || existingSeat.companyId !== context.companyId) {
        return { success: false, error: "Seat not found. Please use get_org_chart to find valid seat IDs." };
      }
      if (params.parentSeatId) {
        const parentSeat = await storage.getOrgChartSeat(params.parentSeatId);
        if (!parentSeat || parentSeat.companyId !== context.companyId) {
          return { success: false, error: "Parent seat not found. Please use get_org_chart to find valid seat IDs." };
        }
        if (params.parentSeatId === params.seatId) {
          return { success: false, error: "A seat cannot report to itself." };
        }
      }
      const updates: any = {};
      if (params.title) updates.title = params.title;
      if (params.parentSeatId !== undefined) updates.parentSeatId = params.parentSeatId;
      const seat = await storage.updateOrgChartSeat(params.seatId, updates);
      await webSocketBroadcaster.broadcastCacheInvalidation(context.companyId, ['/api/org-chart']);
      return { success: true, message: `Seat updated successfully.`, seat };
    }
  },
  {
    name: "assign_user_to_seat",
    description: "ASSIGN A USER TO A SEAT ON THE ACCOUNTABILITY CHART - Assigns a person to fill a specific seat. Use get_org_chart to find the seat ID and list_company_users to find the user ID.",
    parameters: {
      type: "object",
      properties: {
        seatId: { type: "string", description: "The ID of the seat to assign the user to" },
        userId: { type: "string", description: "The ID of the user to assign to the seat" },
        isPrimary: { type: "boolean", description: "Whether this is the primary seat holder (default true)" }
      },
      required: ["seatId", "userId"]
    },
    execute: async (params, context) => {
      const isPrimary = params.isPrimary !== undefined ? params.isPrimary : true;
      await storage.addSeatAssignment(params.seatId, params.userId, isPrimary);
      if (isPrimary) {
        await storage.updateOrgChartSeat(params.seatId, { assignedUserId: params.userId });
      }
      await webSocketBroadcaster.broadcastCacheInvalidation(context.companyId, ['/api/org-chart']);
      return { success: true, message: "User assigned to seat successfully." };
    }
  },
  {
    name: "remove_user_from_seat",
    description: "REMOVE A USER FROM A SEAT ON THE ACCOUNTABILITY CHART - Unassigns a person from a seat.",
    parameters: {
      type: "object",
      properties: {
        seatId: { type: "string", description: "The ID of the seat" },
        userId: { type: "string", description: "The ID of the user to remove from the seat" }
      },
      required: ["seatId", "userId"]
    },
    execute: async (params, context) => {
      await storage.removeSeatAssignment(params.seatId, params.userId);
      const remaining = await storage.getSeatAssignments(params.seatId);
      if (remaining.length === 0) {
        await storage.updateOrgChartSeat(params.seatId, { assignedUserId: null });
      } else {
        const primaryAssignment = remaining.find((a: any) => a.isPrimary);
        if (primaryAssignment) {
          await storage.updateOrgChartSeat(params.seatId, { assignedUserId: primaryAssignment.user.id });
        } else {
          await storage.updateOrgChartSeat(params.seatId, { assignedUserId: remaining[0].user.id });
        }
      }
      await webSocketBroadcaster.broadcastCacheInvalidation(context.companyId, ['/api/org-chart']);
      return { success: true, message: "User removed from seat successfully." };
    }
  },
  {
    name: "add_org_chart_role",
    description: "ADD A ROLE/RESPONSIBILITY TO A SEAT ON THE ACCOUNTABILITY CHART - Adds a role or responsibility to an existing seat. Each seat can have multiple roles. Use get_org_chart first to find the seat ID.",
    parameters: {
      type: "object",
      properties: {
        seatId: { type: "string", description: "The ID of the seat to add the role to" },
        title: { type: "string", description: "The title of the role/responsibility (e.g., 'Lead generation', 'Budget management', 'Client relations')" },
        description: { type: "string", description: "Optional description providing more details about this role/responsibility" }
      },
      required: ["seatId", "title"]
    },
    execute: async (params, context) => {
      const role = await storage.createOrgChartRole({
        seatId: params.seatId,
        title: params.title,
        description: params.description || null,
      });
      await webSocketBroadcaster.broadcastCacheInvalidation(context.companyId, ['/api/org-chart']);
      return { success: true, message: `Role "${params.title}" added to seat successfully.`, role };
    }
  },
  {
    name: "update_org_chart_role",
    description: "UPDATE A ROLE/RESPONSIBILITY ON THE ACCOUNTABILITY CHART - Update the title or description of an existing role.",
    parameters: {
      type: "object",
      properties: {
        roleId: { type: "string", description: "The ID of the role to update" },
        title: { type: "string", description: "New title for the role" },
        description: { type: "string", description: "New description for the role" }
      },
      required: ["roleId"]
    },
    execute: async (params, context) => {
      const updates: any = {};
      if (params.title) updates.title = params.title;
      if (params.description !== undefined) updates.description = params.description;
      const role = await storage.updateOrgChartRole(params.roleId, updates);
      await webSocketBroadcaster.broadcastCacheInvalidation(context.companyId, ['/api/org-chart']);
      return { success: true, message: "Role updated successfully.", role };
    }
  },
  {
    name: "delete_org_chart_role",
    description: "DELETE A ROLE/RESPONSIBILITY FROM A SEAT ON THE ACCOUNTABILITY CHART - Removes a role from a seat.",
    parameters: {
      type: "object",
      properties: {
        roleId: { type: "string", description: "The ID of the role to delete" }
      },
      required: ["roleId"]
    },
    execute: async (params, context) => {
      await storage.deleteOrgChartRole(params.roleId);
      await webSocketBroadcaster.broadcastCacheInvalidation(context.companyId, ['/api/org-chart']);
      return { success: true, message: "Role deleted successfully." };
    }
  },
  {
    name: "delete_org_chart_seat",
    description: "DELETE A SEAT FROM THE ACCOUNTABILITY CHART - Removes a seat and all its child seats. Use with caution as this also removes all roles and assignments for the seat and its children.",
    parameters: {
      type: "object",
      properties: {
        seatId: { type: "string", description: "The ID of the seat to delete" },
        deleteChildren: { type: "boolean", description: "If true, deletes all child seats too. If false, only deletes this seat (children become orphaned). Default is true." }
      },
      required: ["seatId"]
    },
    execute: async (params, context) => {
      const deleteChildren = params.deleteChildren !== false;
      if (deleteChildren) {
        await storage.deleteOrgChartSeatWithChildren(params.seatId);
      } else {
        await storage.deleteOrgChartSeat(params.seatId);
      }
      await webSocketBroadcaster.broadcastCacheInvalidation(context.companyId, ['/api/org-chart']);
      return { success: true, message: "Seat deleted successfully." };
    }
  },
  
  // Dashboard Stats - Read only
  {
    name: "get_dashboard_stats",
    description: "Get dashboard statistics for a team or all teams",
    parameters: {
      type: "object",
      properties: {
        teamId: { type: "string", description: "Team ID (use 'ALL' for all teams)" }
      }
    },
    execute: async (params, context) => {
      if (params.teamId === "ALL") {
        return await storage.getDashboardStatsForAllTeams(context.userId);
      }
      const teams = await storage.getUserTeams(context.userId);
      const teamId = params.teamId || teams[0]?.id;
      return await storage.getDashboardStats(teamId);
    }
  },

  // Knowledge Base - Read/Write
  {
    name: "search_knowledge",
    description: "SEARCH KNOWLEDGE BASE - Search through the company knowledge base for information. Use this when user asks questions about procedures, policies, or any company/team information.",
    parameters: {
      type: "object",
      properties: {
        query: { type: "string", description: "Search query - be specific about what information you're looking for" },
        scope: { type: "string", enum: ["company", "team", "private"], description: "Optional: limit search to specific scope" },
        teamId: { type: "string", description: "Optional: limit search to specific team's knowledge" }
      },
      required: ["query"]
    },
    execute: async (params, context) => {
      // Only search across all scopes when both scope and teamId are undefined (true "all scopes" search)
      if (!params.teamId && !params.scope) {
        const userTeams = await storage.getUserTeams(context.userId);
        const allResults = [];
        
        // Search company-wide knowledge
        const companyResults = await storage.searchKnowledge(params.query, {
          companyId: context.companyId,
          scope: "company"
        });
        allResults.push(...companyResults);
        
        // Search all team knowledge bases the user has access to in parallel
        const teamSearchPromises = userTeams.map(team => 
          storage.searchKnowledge(params.query, {
            companyId: context.companyId,
            teamId: team.id,
            scope: "team"
          })
        );
        const teamResults = await Promise.all(teamSearchPromises);
        teamResults.forEach(results => allResults.push(...results));
        
        // Include user's private knowledge
        const privateResults = await storage.searchKnowledge(params.query, {
          companyId: context.companyId,
          userId: context.userId,
          scope: "private"
        });
        allResults.push(...privateResults);
        
        // Remove duplicates (in case some items appear multiple times)
        const uniqueResults = Array.from(new Map(allResults.map(item => [item.id, item])).values());
        return uniqueResults;
      }
      
      // When scope is "team" but no specific teamId, search all teams user has access to
      if (params.scope === "team" && !params.teamId) {
        const userTeams = await storage.getUserTeams(context.userId);
        const allResults = [];
        
        // Search all team knowledge bases the user has access to in parallel
        const teamSearchPromises = userTeams.map(team => 
          storage.searchKnowledge(params.query, {
            companyId: context.companyId,
            teamId: team.id,
            scope: "team"
          })
        );
        const teamResults = await Promise.all(teamSearchPromises);
        teamResults.forEach(results => allResults.push(...results));
        
        // Remove duplicates
        const uniqueResults = Array.from(new Map(allResults.map(item => [item.id, item])).values());
        return uniqueResults;
      }
      
      // Original logic for when specific filters are provided
      const filters = {
        companyId: context.companyId,
        ...(params.teamId && { teamId: params.teamId }),
        ...(params.scope && { scope: params.scope }),
        ...(params.scope === "private" && { userId: context.userId })
      };
      return await storage.searchKnowledge(params.query, filters);
    }
  },

  {
    name: "list_knowledge",
    description: "LIST KNOWLEDGE BASE ITEMS - List all knowledge base articles. Use this to see what information is available in the knowledge base.",
    parameters: {
      type: "object",
      properties: {
        scope: { type: "string", enum: ["company", "team", "private"], description: "Optional: filter by scope - company (all users), team (team members), or private (your personal notes)" },
        teamId: { type: "string", description: "Optional: filter by specific team" }
      }
    },
    execute: async (params, context) => {
      // Only list across all scopes when both scope and teamId are undefined (true "all scopes" list)
      if (!params.teamId && !params.scope) {
        const userTeams = await storage.getUserTeams(context.userId);
        const allItems = [];
        
        // Get company-wide knowledge items
        const companyItems = await storage.listKnowledgeItems({
          companyId: context.companyId,
          scope: "company"
        });
        allItems.push(...companyItems);
        
        // Get knowledge items from all teams the user has access to in parallel
        const teamListPromises = userTeams.map(team => 
          storage.listKnowledgeItems({
            companyId: context.companyId,
            teamId: team.id,
            scope: "team"
          })
        );
        const teamResults = await Promise.all(teamListPromises);
        teamResults.forEach(items => allItems.push(...items));
        
        // Include user's private knowledge
        const privateItems = await storage.listKnowledgeItems({
          companyId: context.companyId,
          userId: context.userId,
          scope: "private"
        });
        allItems.push(...privateItems);
        
        // Remove duplicates (in case some items appear multiple times)
        const uniqueItems = Array.from(new Map(allItems.map(item => [item.id, item])).values());
        return uniqueItems;
      }
      
      // When scope is "team" but no specific teamId, list from all teams user has access to
      if (params.scope === "team" && !params.teamId) {
        const userTeams = await storage.getUserTeams(context.userId);
        const allItems = [];
        
        // Get knowledge items from all teams the user has access to in parallel
        const teamListPromises = userTeams.map(team => 
          storage.listKnowledgeItems({
            companyId: context.companyId,
            teamId: team.id,
            scope: "team"
          })
        );
        const teamResults = await Promise.all(teamListPromises);
        teamResults.forEach(items => allItems.push(...items));
        
        // Remove duplicates
        const uniqueItems = Array.from(new Map(allItems.map(item => [item.id, item])).values());
        return uniqueItems;
      }
      
      // Original logic for when specific filters are provided
      const filters = {
        companyId: context.companyId,
        ...(params.scope && { scope: params.scope }),
        ...(params.teamId && { teamId: params.teamId }),
        ...(params.scope === "private" && { userId: context.userId })
      };
      return await storage.listKnowledgeItems(filters);
    }
  },

  {
    name: "create_knowledge",
    description: "CREATE KNOWLEDGE BASE ITEM - Add new information to the knowledge base. Use this when user wants to save/document procedures, policies, or any important information.",
    parameters: {
      type: "object",
      properties: {
        title: { type: "string", description: "Clear, descriptive title for the knowledge item" },
        content: { type: "string", description: "Detailed content - can include procedures, guidelines, FAQs, etc." },
        type: { type: "string", enum: ["document", "procedure", "policy", "faq", "guide", "other"], description: "Type of knowledge item" },
        scope: { type: "string", enum: ["company", "team", "private"], description: "Who can access this - company (all users), team (team members), or private (your personal notes)" },
        teamId: { type: "string", description: "Required if scope is 'team' - which team this knowledge belongs to" },
        tags: { type: "array", items: { type: "string" }, description: "Optional tags for easier searching and categorization" }
      },
      required: ["title", "content", "type", "scope"]
    },
    execute: async (params, context) => {
      // Validate scope parameter - if missing, prompt for selection
      if (!params.scope) {
        throw new Error(promptScopeSelection());
      }
      
      // Validate team requirement for team scope
      if (params.scope === "team" && !params.teamId) {
        const userTeams = await storage.getUserTeams(context.userId);
        if (userTeams.length === 0) {
          throw new Error("No team available for team-scoped knowledge item");
        }
        // Instead of defaulting, prompt user to select team
        const teamOptions = formatTeamOptions(userTeams);
        throw new Error(promptTeamSelection(teamOptions, " for this knowledge base item"));
      }

      const knowledgeItem = {
        title: params.title,
        content: params.content,
        type: params.type,
        scope: params.scope,
        companyId: context.companyId,
        createdBy: context.userId,
        ...(params.scope === "team" && { teamId: params.teamId }),
        ...(params.scope === "private" && { userId: context.userId }),
        ...(params.tags && { tags: params.tags })
      };

      return await storage.createKnowledgeItem(knowledgeItem);
    }
  },

  {
    name: "get_knowledge",
    description: "GET SPECIFIC KNOWLEDGE ITEM - Retrieve full details of a specific knowledge base item by its ID.",
    parameters: {
      type: "object",
      properties: {
        id: { type: "string", description: "The ID of the knowledge item to retrieve" }
      },
      required: ["id"]
    },
    execute: async (params, context) => {
      return await storage.getKnowledgeItem(params.id);
    }
  },

  {
    name: "update_knowledge",
    description: "UPDATE KNOWLEDGE BASE ITEM - Update existing knowledge base item with new information.",
    parameters: {
      type: "object",
      properties: {
        id: { type: "string", description: "The ID of the knowledge item to update" },
        title: { type: "string", description: "Updated title" },
        content: { type: "string", description: "Updated content" },
        type: { type: "string", enum: ["document", "procedure", "policy", "faq", "guide", "other"], description: "Updated type" },
        tags: { type: "array", items: { type: "string" }, description: "Updated tags" }
      },
      required: ["id"]
    },
    execute: async (params, context) => {
      const { id, ...updates } = params;
      return await storage.updateKnowledgeItem(id, updates);
    }
  },

  // Goal Milestones - Read/Write
  {
    name: "list_goal_milestones",
    description: "LIST MILESTONES FOR A GOAL - Use when user asks about milestones for a specific goal. Shows milestones with titles, due dates, and completion status. Always call this when user asks 'what are the milestones for [goal]', 'show me milestones', or wants to see goal progress.",
    parameters: {
      type: "object",
      properties: {
        goalId: { type: "string", description: "Goal ID to get milestones for - use list_goals first to find the goal ID" }
      },
      required: ["goalId"]
    },
    execute: async (params, context) => {
      // Get goal details and verify access
      const goal = await storage.getGoalWithDetails(params.goalId);
      if (!goal) {
        throw new Error("Goal not found");
      }
      
      // Verify access - goal must belong to user's company (check through teams)
      const goalCompanyId = goal.teams?.[0]?.companyId;
      if (!goalCompanyId || goalCompanyId !== context.companyId) {
        throw new Error("Access denied - goal not found");
      }
      
      // Verify user has access to this goal via team membership
      const userTeams = await storage.getUserTeams(context.userId);
      const hasAccess = goal.teams?.some((goalTeam: any) => 
        userTeams.some((userTeam: any) => userTeam.id === goalTeam.id)
      ) || false;
      
      if (!hasAccess) {
        throw new Error("Access denied - you don't have permission to view this goal");
      }
      
      // Return simple flat milestone objects (like getUserTodos pattern)
      return goal.milestones?.map((milestone: any) => ({
        id: milestone.id,
        title: milestone.title,
        description: milestone.description,
        dueDate: milestone.dueDate,
        completed: milestone.completed,
        assigneeName: milestone.assignee?.username || 'Unassigned',
        goalTitle: goal.title
      })) || [];
    }
  },

  {
    name: "create_milestone", 
    description: "CREATE A NEW MILESTONE - Add a milestone to track progress on a goal. Milestones are key checkpoints with due dates that help break down larger goals into manageable steps.",
    parameters: {
      type: "object",
      properties: {
        goalId: { type: "string", description: "Goal ID to add milestone to - use list_goals to find the goal ID" },
        title: { type: "string", description: "Milestone title - be specific and actionable" },
        description: { type: "string", description: "Optional detailed description of the milestone" },
        dueDate: { type: "string", description: "Due date and time in ISO format (YYYY-MM-DDTHH:MM:SS or YYYY-MM-DD). IMPORTANT: Use the user's local timezone when parsing times. The system will interpret this as local time. Highly recommended for tracking." },
        assigneeId: { type: "string", description: "Optional user ID to assign this milestone to - defaults to current user" }
      },
      required: ["goalId", "title"]
    },
    execute: async (params, context) => {
      // Validate goal exists and verify access
      const goal = await storage.getGoalWithDetails(params.goalId);
      if (!goal) {
        throw new Error("Goal not found");
      }
      
      // Verify access - goal must belong to user's company (check through teams)
      const goalCompanyId = goal.teams?.[0]?.companyId;
      if (!goalCompanyId || goalCompanyId !== context.companyId) {
        throw new Error("Access denied - goal not found");
      }
      
      // Verify user has access to this goal via team membership
      const userTeams = await storage.getUserTeams(context.userId);
      const hasAccess = goal.teams?.some((goalTeam: any) => 
        userTeams.some((userTeam: any) => userTeam.id === goalTeam.id)
      ) || false;
      
      if (!hasAccess) {
        throw new Error("Access denied - you don't have permission to modify this goal");
      }

      // Validate assignee if provided, default to current user
      const assigneeId = await validateAssigneeId(params.assigneeId, context.userId, context.companyId, storage);
      
      // Parse due date with timezone awareness
      const userTimezone = context.userTimezone || 'UTC';
      let dueDate: Date | null = null;
      if (params.dueDate) {
        try {
          dueDate = parseDateWithTimezone(params.dueDate, userTimezone);
          if (!dueDate || isNaN(dueDate.getTime())) {
            throw new Error("Invalid due date format");
          }
        } catch (error) {
          throw new Error("Invalid due date format - use ISO format like '2025-12-31'");
        }
      }

      // Get team IDs for cache invalidation and for linked todo creation
      const teamIds = goal.teams?.map((team: any) => team.id) || [];
      const primaryTeamId = teamIds[0];

      // Use transaction to ensure atomicity of milestone + linked todo creation
      const newMilestone = await db.transaction(async (tx) => {
        // Create the milestone
        const [createdMilestone] = await tx
          .insert(goalMilestones)
          .values({
            goalId: params.goalId,
            title: params.title.trim(),
            description: params.description?.trim() || null,
            dueDate,
            assigneeId,
            completed: false,
          })
          .returning();

        // If assignee is set, create a linked todo atomically (same as normal API)
        if (assigneeId && primaryTeamId) {
          const todoPriority = goal.priority === "company" ? "1" : 
                              goal.priority === "team" ? "2" : "3";
          
          const [linkedTodo] = await tx
            .insert(todos)
            .values({
              title: `[Milestone] ${params.title.trim()}`,
              description: params.description?.trim() || `Milestone from goal: ${goal.title || 'Unknown Goal'}`,
              assigneeId,
              createdBy: context.userId,
              teamId: primaryTeamId,
              goalId: goal.id,
              dueDate,
              priority: todoPriority,
              status: 'not_started',
            })
            .returning();

          // Also create the goal-todo relationship so it shows in Related Todos
          if (goal.id) {
            await tx.insert(goalTodos).values({
              goalId: goal.id,
              todoId: linkedTodo.id,
            });
          }

          // Update milestone with linked todo ID within same transaction
          const [updatedMilestone] = await tx
            .update(goalMilestones)
            .set({ linkedTodoId: linkedTodo.id })
            .where(eq(goalMilestones.id, createdMilestone.id))
            .returning();

          console.log(`✅ AI: Created linked todo for milestone "${params.title.trim()}" linked to goal "${goal.title}"`);
          return updatedMilestone;
        }

        return createdMilestone;
      });
      
      // Broadcast comprehensive cache invalidation for real-time updates
      const cacheKeys = [
        `/api/goals`,
        `/api/goals/${params.goalId}`,
        `/api/goals/${params.goalId}/details`,
        `/api/goals/${params.goalId}/milestones`,
        `/api/users/${assigneeId}/milestones`,
        `/api/dashboard/stats`,
        ...teamIds.map(teamId => `/api/teams/${teamId}/goals`),
        ...teamIds.map(teamId => `/api/teams/${teamId}/todos`)
      ];
      
      await webSocketBroadcaster.broadcastCacheInvalidation(context.companyId, cacheKeys, {
        action: 'create',
        entityType: 'milestone',
        entityId: newMilestone.id,
        userId: context.userId
      });

      return {
        ...newMilestone,
        goalTitle: goal.title,
        assigneeName: assigneeId === context.userId ? 'You' : 'Assigned user'
      };
    }
  },

  {
    name: "update_milestone",
    description: "UPDATE MILESTONE - Modify milestone properties like due date, title, description, or completion status. Use this to change milestone due dates, mark as complete, or update details.",
    parameters: {
      type: "object", 
      properties: {
        milestoneId: { type: "string", description: "Milestone ID to update - use list_goal_milestones to find milestone IDs" },
        title: { type: "string", description: "Updated milestone title" },
        description: { type: "string", description: "Updated milestone description" },
        dueDate: { type: "string", description: "Updated due date in ISO format (e.g., '2025-12-31')" },
        completed: { type: "boolean", description: "Mark milestone as completed (true) or incomplete (false)" },
        assigneeId: { type: "string", description: "Updated assignee user ID" }
      },
      required: ["milestoneId"]
    },
    execute: async (params, context) => {
      const { milestoneId, ...updates } = params;
      
      // Get milestone details to verify access
      const milestones = await storage.getMilestonesByUser(context.userId, context.companyId);
      const milestone = milestones.find((m: any) => m.id === milestoneId);
      
      if (!milestone) {
        throw new Error("Milestone not found or access denied");
      }
      
      // Get goal details to verify access
      const goal = await storage.getGoalWithDetails(milestone.goalId);
      if (!goal) {
        throw new Error("Access denied - goal not found");
      }
      
      // Verify user has access to this goal via team membership
      const userTeams = await storage.getUserTeams(context.userId);
      const hasAccess = goal.teams?.some((goalTeam: any) => 
        userTeams.some((userTeam: any) => userTeam.id === goalTeam.id)
      ) || false;
      
      if (!hasAccess) {
        throw new Error("Access denied - you don't have permission to modify this milestone");
      }
      
      // Validate and parse due date if provided
      if (updates.dueDate) {
        try {
          const dueDate = new Date(updates.dueDate);
          if (isNaN(dueDate.getTime())) {
            throw new Error("Invalid due date format");
          }
          updates.dueDate = dueDate;
        } catch (error) {
          throw new Error("Invalid due date format - use ISO format like '2025-12-31'");
        }
      }

      // If marking as completed, set completion timestamp
      if (updates.completed === true) {
        updates.completedAt = new Date();
      } else if (updates.completed === false) {
        updates.completedAt = null;
      }

      // Validate assignee if provided
      if (updates.assigneeId) {
        updates.assigneeId = await validateAssigneeId(updates.assigneeId, context.userId, context.companyId, storage);
      }
      
      // Trim text fields
      if (updates.title) {
        updates.title = updates.title.trim();
      }
      if (updates.description) {
        updates.description = updates.description.trim();
      }

      // Get team IDs for cache invalidation and linked todo creation
      const teamIds = goal.teams?.map((team: any) => team.id) || [];
      const primaryTeamId = teamIds[0];

      // Use transaction to ensure atomicity of milestone update + linked todo sync
      const updatedMilestone = await db.transaction(async (tx) => {
        // Build update values
        const milestoneUpdateValues: any = { updatedAt: new Date() };
        if (updates.title !== undefined) milestoneUpdateValues.title = updates.title;
        if (updates.description !== undefined) milestoneUpdateValues.description = updates.description;
        if (updates.dueDate !== undefined) milestoneUpdateValues.dueDate = updates.dueDate;
        if (updates.completed !== undefined) milestoneUpdateValues.completed = updates.completed;
        if (updates.completedAt !== undefined) milestoneUpdateValues.completedAt = updates.completedAt;
        if (updates.assigneeId !== undefined) milestoneUpdateValues.assigneeId = updates.assigneeId;
        
        // Update the milestone
        const [updated] = await tx
          .update(goalMilestones)
          .set(milestoneUpdateValues)
          .where(eq(goalMilestones.id, milestoneId))
          .returning();
        
        // Case 1: Assignee is being set and no linked todo exists - create new todo atomically
        if (updates.assigneeId && !milestone.linkedTodoId && primaryTeamId) {
          const todoPriority = goal.priority === "company" ? "1" : 
                              goal.priority === "team" ? "2" : "3";
          
          const [linkedTodo] = await tx
            .insert(todos)
            .values({
              title: `[Milestone] ${updated.title}`,
              description: updated.description || `Milestone from goal: ${goal.title || 'Unknown Goal'}`,
              assigneeId: updates.assigneeId,
              createdBy: context.userId,
              teamId: primaryTeamId,
              goalId: goal.id,
              dueDate: updated.dueDate,
              priority: todoPriority,
              status: 'not_started',
            })
            .returning();
          
          // Also create the goal-todo relationship so it shows in Related Todos
          if (goal.id) {
            await tx.insert(goalTodos).values({
              goalId: goal.id,
              todoId: linkedTodo.id,
            });
          }
          
          // Update milestone with linked todo ID
          const [finalMilestone] = await tx
            .update(goalMilestones)
            .set({ linkedTodoId: linkedTodo.id })
            .where(eq(goalMilestones.id, milestoneId))
            .returning();
          
          console.log(`✅ AI: Created linked todo for milestone "${updated.title}" linked to goal "${goal.title}"`);
          return finalMilestone;
        }
        // Case 2: Linked todo exists - sync changes to it
        else if (milestone.linkedTodoId) {
          const todoUpdates: any = {};
          
          if (updates.title !== undefined) {
            todoUpdates.title = `[Milestone] ${updates.title}`;
          }
          if (updates.dueDate !== undefined) {
            todoUpdates.dueDate = updates.dueDate;
          }
          if (updates.completed !== undefined) {
            todoUpdates.status = updates.completed ? 'completed' : 'not_started';
            todoUpdates.completedAt = updates.completed ? new Date() : null;
          }
          if (updates.assigneeId !== undefined) {
            todoUpdates.assigneeId = updates.assigneeId;
          }
          
          if (Object.keys(todoUpdates).length > 0) {
            await tx
              .update(todos)
              .set(todoUpdates)
              .where(eq(todos.id, milestone.linkedTodoId));
            console.log(`🔄 AI: Synced milestone changes to linked todo ${milestone.linkedTodoId}`);
          }
        }
        
        return updated;
      });
      
      if (updatedMilestone) {
        // Build cache keys - include both old and new assignee if owner changed
        const assigneeCacheKeys = [];
        if (milestone.assigneeId) {
          assigneeCacheKeys.push(`/api/users/${milestone.assigneeId}/milestones`); // Old assignee
        }
        if (updatedMilestone.assigneeId && updatedMilestone.assigneeId !== milestone.assigneeId) {
          assigneeCacheKeys.push(`/api/users/${updatedMilestone.assigneeId}/milestones`); // New assignee
        }
        
        // Broadcast comprehensive cache invalidation
        const cacheKeys = [
          `/api/goals`,
          `/api/goals/${milestone.goalId}`,
          `/api/goals/${milestone.goalId}/details`,
          `/api/goals/${milestone.goalId}/milestones`,
          ...assigneeCacheKeys,
          `/api/dashboard/stats`,
          ...teamIds.map(teamId => `/api/teams/${teamId}/goals`),
          ...teamIds.map(teamId => `/api/teams/${teamId}/todos`)
        ];
        
        await webSocketBroadcaster.broadcastCacheInvalidation(context.companyId, cacheKeys, {
          action: 'update',
          entityType: 'milestone',
          entityId: milestoneId,
          userId: context.userId
        });
      }

      return updatedMilestone;
    }
  },

  {
    name: "delete_milestone",
    description: "DELETE MILESTONE - Remove a milestone from a goal. Use this when a milestone is no longer needed or was created by mistake.",
    parameters: {
      type: "object",
      properties: {
        milestoneId: { type: "string", description: "Milestone ID to delete - use list_goal_milestones to find milestone IDs" }
      },
      required: ["milestoneId"]
    },
    execute: async (params, context) => {
      // Get milestone details before deletion for access validation and cache invalidation
      const milestones = await storage.getMilestonesByUser(context.userId, context.companyId);
      const milestone = milestones.find((m: any) => m.id === params.milestoneId);
      
      if (!milestone) {
        throw new Error("Milestone not found or access denied");
      }
      
      // Get goal details to verify access
      const goal = await storage.getGoalWithDetails(milestone.goalId);
      if (!goal) {
        throw new Error("Access denied - goal not found");
      }
      
      // Verify user has access to this goal via team membership
      const userTeams = await storage.getUserTeams(context.userId);
      const hasAccess = goal.teams?.some((goalTeam: any) => 
        userTeams.some((userTeam: any) => userTeam.id === goalTeam.id)
      ) || false;
      
      if (!hasAccess) {
        throw new Error("Access denied - you don't have permission to delete this milestone");
      }

      await storage.deleteGoalMilestone(params.milestoneId);
      
      // Get team IDs for cache invalidation
      const teamIds = goal.teams?.map((team: any) => team.id) || [];
      
      // Broadcast comprehensive cache invalidation
      const cacheKeys = [
        `/api/goals`,
        `/api/goals/${milestone.goalId}`,
        `/api/goals/${milestone.goalId}/details`,
        `/api/goals/${milestone.goalId}/milestones`,
        `/api/users/${context.userId}/milestones`,
        `/api/dashboard/stats`,
        ...teamIds.map(teamId => `/api/teams/${teamId}/goals`)
      ];
      
      await webSocketBroadcaster.broadcastCacheInvalidation(context.companyId, cacheKeys, {
        action: 'delete',
        entityType: 'milestone',
        entityId: params.milestoneId,
        userId: context.userId
      });

      return { 
        success: true, 
        message: `Milestone "${milestone.title}" deleted successfully`,
        goalTitle: milestone.goal?.title || 'Unknown goal'
      };
    }
  },

  // Process Map AI Tools - Only available to owners
  {
    name: "list_my_process_maps",
    description: "LIST PROCESS MAPS I OWN - Get all process maps where you are the owner through your org chart seat assignment. Only process maps you own can be edited via AI. Use this to see which process maps you can create/edit with AI assistance.",
    parameters: {
      type: "object",
      properties: {},
      required: []
    },
    execute: async (params, context) => {
      try {
        const ownedProcessMaps = await storage.getProcessMapsOwnedByUser(context.userId, context.companyId);
        
        if (ownedProcessMaps.length === 0) {
          // Check if user has any seats assigned
          const userSeats = await storage.getUserAssignedSeats(context.userId, context.companyId);
          if (userSeats.length === 0) {
            return {
              success: true,
              processMaps: [],
              message: "You don't have any org chart seats assigned. Ask an admin to assign you to a seat on the org chart, then you can own process maps.",
              hint: "Process map ownership is tied to org chart seats"
            };
          }
          return {
            success: true,
            processMaps: [],
            seats: userSeats.map(s => ({ id: s.id, title: s.title })),
            message: "You don't own any process maps yet. You can create a new process map and it will be assigned to one of your seats.",
            hint: "Use create_process_map to create a new one"
          };
        }

        return {
          success: true,
          processMaps: ownedProcessMaps.map(pm => ({
            id: pm.id,
            name: pm.name,
            description: pm.description,
            owningSeat: pm.owningSeat ? { id: pm.owningSeat.id, title: pm.owningSeat.title } : null,
            teams: pm.teams?.map((t: any) => ({ id: t.id, name: t.name })) || [],
            stageCount: pm.stages?.length || 0,
            stages: pm.stages?.map((s: any) => ({
              id: s.id,
              name: s.name,
              order: s.stageOrder,
              seatTitle: s.seat?.title
            })) || []
          })),
          count: ownedProcessMaps.length
        };
      } catch (error) {
        console.error('Error listing owned process maps:', error);
        throw new Error('Failed to list your process maps');
      }
    }
  },

  {
    name: "create_process_map",
    description: "CREATE A NEW PROCESS MAP - Create a new process map that you will own through your org chart seat. You must have at least one seat assigned in the org chart to create a process map. The process map will be owned by one of your seats.",
    parameters: {
      type: "object",
      properties: {
        name: { type: "string", description: "Name of the process map (e.g., 'Customer Onboarding Process', 'Sales Pipeline')" },
        description: { type: "string", description: "Optional description of what this process covers" },
        seatId: { type: "string", description: "Optional: ID of your seat to assign ownership. If not provided, will use your first assigned seat." }
      },
      required: ["name"]
    },
    execute: async (params, context) => {
      try {
        // Get user's assigned seats
        const userSeats = await storage.getUserAssignedSeats(context.userId, context.companyId);
        
        if (userSeats.length === 0) {
          return {
            success: false,
            error: "You need to be assigned to an org chart seat before you can create process maps. Ask an admin to assign you to a seat."
          };
        }

        // Determine which seat to use for ownership
        let owningSeatId = params.seatId;
        if (!owningSeatId) {
          owningSeatId = userSeats[0].id;
        } else {
          // Verify the provided seatId belongs to the user
          const validSeat = userSeats.find(s => s.id === owningSeatId);
          if (!validSeat) {
            return {
              success: false,
              error: "The specified seat doesn't belong to you. You can only create process maps owned by your own seats.",
              yourSeats: userSeats.map(s => ({ id: s.id, title: s.title }))
            };
          }
        }

        // Create the process map
        const processMap = await storage.createProcessMap({
          name: params.name,
          description: params.description || null,
          owningSeatId
        }, context.companyId);

        // Get the seat details for response
        const seat = userSeats.find(s => s.id === owningSeatId);

        // Broadcast cache invalidation
        await webSocketBroadcaster.broadcastCacheInvalidation(context.companyId, [
          '/api/process-maps',
          '/api/dashboard'
        ], {
          action: 'create',
          entityType: 'processMap',
          entityId: processMap.id,
          userId: context.userId
        });

        return {
          success: true,
          processMap: {
            id: processMap.id,
            name: processMap.name,
            description: processMap.description,
            owningSeat: seat ? { id: seat.id, title: seat.title } : null
          },
          message: `Process map "${params.name}" created successfully! You can now add stages to it.`,
          hint: "Use add_process_stage to add stages to this process map"
        };
      } catch (error) {
        console.error('Error creating process map:', error);
        throw new Error('Failed to create process map');
      }
    }
  },

  {
    name: "update_process_map",
    description: "UPDATE A PROCESS MAP YOU OWN - Update the name or description of a process map. You can only update process maps that you own through your org chart seat.",
    parameters: {
      type: "object",
      properties: {
        processMapId: { type: "string", description: "ID of the process map to update - use list_my_process_maps to find IDs" },
        name: { type: "string", description: "New name for the process map" },
        description: { type: "string", description: "New description for the process map" }
      },
      required: ["processMapId"]
    },
    execute: async (params, context) => {
      try {
        // Verify ownership
        const ownedProcessMaps = await storage.getProcessMapsOwnedByUser(context.userId, context.companyId);
        const processMap = ownedProcessMaps.find(pm => pm.id === params.processMapId);
        
        if (!processMap) {
          return {
            success: false,
            error: "Process map not found or you don't own it. You can only edit process maps assigned to your org chart seats.",
            hint: "Use list_my_process_maps to see process maps you can edit"
          };
        }

        const updates: any = {};
        if (params.name) updates.name = params.name;
        if (params.description !== undefined) updates.description = params.description;

        if (Object.keys(updates).length === 0) {
          return {
            success: false,
            error: "No updates provided. Specify 'name' and/or 'description' to update."
          };
        }

        const updatedProcessMap = await storage.updateProcessMap(params.processMapId, updates, context.companyId);

        // Broadcast cache invalidation
        await webSocketBroadcaster.broadcastCacheInvalidation(context.companyId, [
          '/api/process-maps',
          `/api/process-maps/${params.processMapId}`,
          '/api/dashboard'
        ], {
          action: 'update',
          entityType: 'processMap',
          entityId: params.processMapId,
          userId: context.userId
        });

        return {
          success: true,
          processMap: {
            id: updatedProcessMap.id,
            name: updatedProcessMap.name,
            description: updatedProcessMap.description
          },
          message: `Process map updated successfully!`
        };
      } catch (error) {
        console.error('Error updating process map:', error);
        throw new Error('Failed to update process map');
      }
    }
  },

  {
    name: "add_process_stage",
    description: "ADD A STAGE TO A PROCESS MAP YOU OWN - Add a new stage to a process map. Stages represent steps in the process flow. You can only add stages to process maps you own.",
    parameters: {
      type: "object",
      properties: {
        processMapId: { type: "string", description: "ID of the process map to add the stage to" },
        name: { type: "string", description: "Name of the stage (e.g., 'Initial Contact', 'Proposal Sent', 'Contract Signed')" },
        description: { type: "string", description: "Description of what happens in this stage" },
        stageOrder: { type: "number", description: "Position of this stage (0-based index). If not provided, adds to the end." },
        slaValue: { type: "number", description: "Optional SLA value (e.g., 24 for 24 hours)" },
        slaUnit: { type: "string", description: "Optional SLA unit: 'minutes', 'hours', or 'days'" },
        touchpoints: { type: "array", items: { type: "string" }, description: "Optional list of touchpoints/interactions in this stage" },
        emotions: { type: "array", items: { type: "string" }, description: "Optional list of customer emotions at this stage" },
        painPoints: { type: "array", items: { type: "string" }, description: "Optional list of pain points or challenges in this stage" }
      },
      required: ["processMapId", "name"]
    },
    execute: async (params, context) => {
      try {
        // Verify ownership
        const ownedProcessMaps = await storage.getProcessMapsOwnedByUser(context.userId, context.companyId);
        const processMap = ownedProcessMaps.find(pm => pm.id === params.processMapId);
        
        if (!processMap) {
          return {
            success: false,
            error: "Process map not found or you don't own it. You can only add stages to process maps assigned to your org chart seats.",
            hint: "Use list_my_process_maps to see process maps you can edit"
          };
        }

        // Determine stage order
        const existingStages = processMap.stages || [];
        const stageOrder = params.stageOrder !== undefined 
          ? params.stageOrder 
          : existingStages.length;

        // Create the stage
        const stage = await storage.createProcessStage({
          processMapId: params.processMapId,
          name: params.name,
          description: params.description || null,
          stageOrder,
          slaValue: params.slaValue || null,
          slaUnit: params.slaUnit as any || null,
          touchpoints: params.touchpoints || null,
          emotions: params.emotions || null,
          painPoints: params.painPoints || null,
          seatId: null
        });

        // Broadcast cache invalidation
        await webSocketBroadcaster.broadcastCacheInvalidation(context.companyId, [
          '/api/process-maps',
          `/api/process-maps/${params.processMapId}`,
          `/api/process-maps/${params.processMapId}/stages`,
          '/api/dashboard'
        ], {
          action: 'create',
          entityType: 'processStage',
          entityId: stage.id,
          userId: context.userId
        });

        return {
          success: true,
          stage: {
            id: stage.id,
            name: stage.name,
            description: stage.description,
            stageOrder: stage.stageOrder,
            slaValue: stage.slaValue,
            slaUnit: stage.slaUnit
          },
          processMapName: processMap.name,
          message: `Stage "${params.name}" added to "${processMap.name}" at position ${stageOrder + 1}`
        };
      } catch (error) {
        console.error('Error adding process stage:', error);
        throw new Error('Failed to add process stage');
      }
    }
  },

  {
    name: "update_process_stage",
    description: "UPDATE A STAGE IN A PROCESS MAP YOU OWN - Update an existing stage's details. You can only update stages in process maps you own.",
    parameters: {
      type: "object",
      properties: {
        stageId: { type: "string", description: "ID of the stage to update" },
        name: { type: "string", description: "New name for the stage" },
        description: { type: "string", description: "New description for the stage" },
        stageOrder: { type: "number", description: "New position for this stage" },
        slaValue: { type: "number", description: "New SLA value" },
        slaUnit: { type: "string", description: "New SLA unit: 'minutes', 'hours', or 'days'" },
        touchpoints: { type: "array", items: { type: "string" }, description: "New list of touchpoints" },
        emotions: { type: "array", items: { type: "string" }, description: "New list of emotions" },
        painPoints: { type: "array", items: { type: "string" }, description: "New list of pain points" }
      },
      required: ["stageId"]
    },
    execute: async (params, context) => {
      try {
        // Get all owned process maps to find the stage
        const ownedProcessMaps = await storage.getProcessMapsOwnedByUser(context.userId, context.companyId);
        
        let foundStage = null;
        let foundProcessMap = null;
        
        for (const pm of ownedProcessMaps) {
          const stage = pm.stages?.find((s: any) => s.id === params.stageId);
          if (stage) {
            foundStage = stage;
            foundProcessMap = pm;
            break;
          }
        }
        
        if (!foundStage || !foundProcessMap) {
          return {
            success: false,
            error: "Stage not found or you don't own the process map it belongs to.",
            hint: "Use list_my_process_maps to see your process maps and their stages"
          };
        }

        const updates: any = {};
        if (params.name) updates.name = params.name;
        if (params.description !== undefined) updates.description = params.description;
        if (params.stageOrder !== undefined) updates.stageOrder = params.stageOrder;
        if (params.slaValue !== undefined) updates.slaValue = params.slaValue;
        if (params.slaUnit !== undefined) updates.slaUnit = params.slaUnit;
        if (params.touchpoints !== undefined) updates.touchpoints = params.touchpoints;
        if (params.emotions !== undefined) updates.emotions = params.emotions;
        if (params.painPoints !== undefined) updates.painPoints = params.painPoints;

        if (Object.keys(updates).length === 0) {
          return {
            success: false,
            error: "No updates provided."
          };
        }

        const updatedStage = await storage.updateProcessStage(params.stageId, updates, context.companyId);

        // Broadcast cache invalidation
        await webSocketBroadcaster.broadcastCacheInvalidation(context.companyId, [
          '/api/process-maps',
          `/api/process-maps/${foundProcessMap.id}`,
          `/api/process-maps/${foundProcessMap.id}/stages`,
          '/api/dashboard'
        ], {
          action: 'update',
          entityType: 'processStage',
          entityId: params.stageId,
          userId: context.userId
        });

        return {
          success: true,
          stage: {
            id: updatedStage.id,
            name: updatedStage.name,
            description: updatedStage.description,
            stageOrder: updatedStage.stageOrder
          },
          processMapName: foundProcessMap.name,
          message: `Stage updated successfully in "${foundProcessMap.name}"`
        };
      } catch (error) {
        console.error('Error updating process stage:', error);
        throw new Error('Failed to update process stage');
      }
    }
  },

  {
    name: "delete_process_stage",
    description: "DELETE A STAGE FROM A PROCESS MAP YOU OWN - Remove a stage from a process map. You can only delete stages from process maps you own.",
    parameters: {
      type: "object",
      properties: {
        stageId: { type: "string", description: "ID of the stage to delete" }
      },
      required: ["stageId"]
    },
    execute: async (params, context) => {
      try {
        // Get all owned process maps to find the stage
        const ownedProcessMaps = await storage.getProcessMapsOwnedByUser(context.userId, context.companyId);
        
        let foundStage = null;
        let foundProcessMap = null;
        
        for (const pm of ownedProcessMaps) {
          const stage = pm.stages?.find((s: any) => s.id === params.stageId);
          if (stage) {
            foundStage = stage;
            foundProcessMap = pm;
            break;
          }
        }
        
        if (!foundStage || !foundProcessMap) {
          return {
            success: false,
            error: "Stage not found or you don't own the process map it belongs to.",
            hint: "Use list_my_process_maps to see your process maps and their stages"
          };
        }

        await storage.deleteProcessStage(params.stageId, context.companyId);

        // Broadcast cache invalidation
        await webSocketBroadcaster.broadcastCacheInvalidation(context.companyId, [
          '/api/process-maps',
          `/api/process-maps/${foundProcessMap.id}`,
          `/api/process-maps/${foundProcessMap.id}/stages`,
          '/api/dashboard'
        ], {
          action: 'delete',
          entityType: 'processStage',
          entityId: params.stageId,
          userId: context.userId
        });

        return {
          success: true,
          deletedStageName: foundStage.name,
          processMapName: foundProcessMap.name,
          message: `Stage "${foundStage.name}" deleted from "${foundProcessMap.name}"`
        };
      } catch (error) {
        console.error('Error deleting process stage:', error);
        throw new Error('Failed to delete process stage');
      }
    }
  },

  {
    name: "delete_process_map",
    description: "DELETE A PROCESS MAP YOU OWN - Permanently delete a process map and all its stages. You can only delete process maps you own.",
    parameters: {
      type: "object",
      properties: {
        processMapId: { type: "string", description: "ID of the process map to delete" },
        confirmName: { type: "string", description: "Type the exact name of the process map to confirm deletion" }
      },
      required: ["processMapId", "confirmName"]
    },
    execute: async (params, context) => {
      try {
        // Verify ownership
        const ownedProcessMaps = await storage.getProcessMapsOwnedByUser(context.userId, context.companyId);
        const processMap = ownedProcessMaps.find(pm => pm.id === params.processMapId);
        
        if (!processMap) {
          return {
            success: false,
            error: "Process map not found or you don't own it.",
            hint: "Use list_my_process_maps to see process maps you can delete"
          };
        }

        // Verify confirmation name matches
        if (params.confirmName !== processMap.name) {
          return {
            success: false,
            error: `Confirmation name doesn't match. Please type "${processMap.name}" exactly to confirm deletion.`,
            processMapName: processMap.name
          };
        }

        await storage.deleteProcessMap(params.processMapId, context.companyId);

        // Broadcast cache invalidation
        await webSocketBroadcaster.broadcastCacheInvalidation(context.companyId, [
          '/api/process-maps',
          `/api/process-maps/${params.processMapId}`,
          '/api/dashboard'
        ], {
          action: 'delete',
          entityType: 'processMap',
          entityId: params.processMapId,
          userId: context.userId
        });

        return {
          success: true,
          deletedProcessMapName: processMap.name,
          message: `Process map "${processMap.name}" and all its stages have been permanently deleted.`
        };
      } catch (error) {
        console.error('Error deleting process map:', error);
        throw new Error('Failed to delete process map');
      }
    }
  },

  // Scorecard Metrics/Measurables Tools
  {
    name: "list_scorecard_metrics",
    description: "LIST USER'S SCORECARD METRICS AND MEASURABLES - Get all tracked metrics/measurables for the user with their current values and goals. Use this when users ask about their metrics, KPIs, measurables, or performance data.",
    parameters: {
      type: "object",
      properties: {
        ownerName: { type: "string", description: "Optional: Name of a specific person to get metrics for. If not provided, returns the current user's metrics." }
      }
    },
    execute: async (params, context) => {
      try {
        let targetUserId = context.userId;
        
        // If ownerName is provided, find that user
        if (params.ownerName) {
          const validatedId = await validateAssigneeId(params.ownerName, context.userId, context.companyId, storage);
          targetUserId = validatedId;
        }
        
        const metrics = await storage.getScorecardLineItemsWithLatestEntries(targetUserId, context.companyId) || [];
        
        if (!metrics || metrics.length === 0) {
          return {
            success: true,
            metrics: [],
            count: 0,
            message: "No scorecard metrics found for this user."
          };
        }
        
        const formattedMetrics = metrics.map(metric => {
          const latestValue = metric.latestEntry?.value || null;
          const meetsGoal = latestValue && metric.goalValue ? 
            evaluateMetricGoal(latestValue, metric.goalValue, metric.orientationRule) : null;
          
          return {
            id: metric.id,
            title: metric.title,
            description: metric.description,
            currentValue: latestValue,
            goalValue: metric.goalValue,
            unitType: metric.unitType,
            periodInterval: metric.periodInterval,
            meetsGoal: meetsGoal,
            orientationRule: metric.orientationRule,
            lastUpdated: metric.latestEntry?.periodEnd || null
          };
        });
        
        return {
          success: true,
          metrics: formattedMetrics,
          count: formattedMetrics.length,
          message: `Found ${formattedMetrics.length} scorecard metric(s).`
        };
      } catch (error) {
        console.error('Error listing scorecard metrics:', error);
        throw new Error('Failed to list scorecard metrics');
      }
    }
  },

  {
    name: "get_scorecard_metric",
    description: "GET DETAILS OF A SPECIFIC SCORECARD METRIC - Get detailed information about a specific metric/measurable including recent values and trend. Use when user asks about a specific metric by name.",
    parameters: {
      type: "object",
      properties: {
        metricName: { type: "string", description: "The name/title of the metric to look up (partial match supported)" }
      },
      required: ["metricName"]
    },
    execute: async (params, context) => {
      try {
        const metrics = await storage.getScorecardLineItemsWithLatestEntries(context.userId, context.companyId) || [];
        
        if (!metrics || metrics.length === 0) {
          return {
            success: false,
            error: `No scorecard metrics found for this user.`,
            availableMetrics: 'None',
            hint: "The user needs to create scorecard metrics first."
          };
        }
        
        // Find metric by name (case-insensitive partial match)
        const searchTerm = params.metricName.toLowerCase();
        const matchedMetric = metrics.find(m => 
          m.title.toLowerCase().includes(searchTerm) ||
          m.description?.toLowerCase().includes(searchTerm)
        );
        
        if (!matchedMetric) {
          // Return list of available metrics to help user
          const availableMetrics = metrics.map(m => m.title).join(', ');
          return {
            success: false,
            error: `Metric "${params.metricName}" not found.`,
            availableMetrics: availableMetrics || 'No metrics available',
            hint: "Try using one of the available metric names listed above."
          };
        }
        
        // Get recent entries for this metric
        const endDate = new Date();
        const startDate = new Date();
        startDate.setDate(startDate.getDate() - 30); // Last 30 days
        
        const recentEntries = await storage.getEntriesByLineItem(matchedMetric.id, startDate, endDate);
        
        const latestValue = matchedMetric.latestEntry?.value || null;
        const meetsGoal = latestValue && matchedMetric.goalValue ? 
          evaluateMetricGoal(latestValue, matchedMetric.goalValue, matchedMetric.orientationRule) : null;
        
        return {
          success: true,
          metric: {
            id: matchedMetric.id,
            title: matchedMetric.title,
            description: matchedMetric.description,
            currentValue: latestValue,
            goalValue: matchedMetric.goalValue,
            unitType: matchedMetric.unitType,
            periodInterval: matchedMetric.periodInterval,
            meetsGoal: meetsGoal,
            orientationRule: matchedMetric.orientationRule,
            lastUpdated: matchedMetric.latestEntry?.periodEnd || null
          },
          recentEntries: recentEntries.slice(0, 10).map(e => ({
            value: e.value,
            periodStart: e.periodStart,
            periodEnd: e.periodEnd,
            notes: e.notes
          })),
          message: meetsGoal === true 
            ? `${matchedMetric.title} is at ${latestValue} and meeting the goal of ${matchedMetric.goalValue}!`
            : meetsGoal === false
            ? `${matchedMetric.title} is at ${latestValue}, which is ${matchedMetric.orientationRule === 'greater_than_or_equal' ? 'below' : 'above'} the goal of ${matchedMetric.goalValue}.`
            : `${matchedMetric.title} is currently at ${latestValue || 'no data'}.`
        };
      } catch (error) {
        console.error('Error getting scorecard metric:', error);
        throw new Error('Failed to get scorecard metric');
      }
    }
  },

  // Google Calendar Integration - Reading Events
  {
    name: "list_google_calendar_events",
    description: "LIST EVENTS FROM USER'S GOOGLE CALENDAR - Use when user asks about their schedule, calendar, upcoming meetings, or what's on their agenda. Returns events within a date range. Always check for conflicts before scheduling new events. IMPORTANT: If user hasn't connected Google Calendar, guide them to Settings > Integrations to connect it.",
    parameters: {
      type: "object",
      properties: {
        startDate: { type: "string", description: "Start date for event search in ISO 8601 format (e.g., '2025-01-15' or '2025-01-15T09:00:00'). For 'today', use today's date. For 'this week', use the start of the current week." },
        endDate: { type: "string", description: "End date for event search in ISO 8601 format. For 'today', use end of today. For 'this week', use end of week." },
        calendarId: { type: "string", description: "Optional: Specific calendar ID. Defaults to user's primary calendar." }
      },
      required: ["startDate", "endDate"]
    },
    execute: async (params, context) => {
      try {
        const userTimezone = context.userTimezone || 'UTC';
        
        // If endDate is date-only (no time component), advance to start of next day
        // Google Calendar timeMax is exclusive, so this covers the full day
        // e.g. "2026-02-09" becomes "2026-02-10T00:00:00" to include all of Feb 9
        let endDateStr = params.endDate;
        if (endDateStr && !endDateStr.includes('T')) {
          const match = endDateStr.match(/^(\d{4})-(\d{2})-(\d{2})/);
          if (match) {
            const nextDay = new Date(parseInt(match[1]), parseInt(match[2]) - 1, parseInt(match[3]) + 1);
            endDateStr = `${nextDay.getFullYear()}-${String(nextDay.getMonth() + 1).padStart(2, '0')}-${String(nextDay.getDate()).padStart(2, '0')}T00:00:00`;
          }
        }
        
        // Parse dates with timezone awareness
        const startDate = parseDateWithTimezone(params.startDate, userTimezone);
        const endDate = parseDateWithTimezone(endDateStr, userTimezone);
        
        if (!startDate || !endDate) {
          return {
            success: false,
            events: [],
            message: "Invalid date format. Please use ISO 8601 format (e.g., '2025-01-15' or '2025-01-15T09:00:00')."
          };
        }

        const events = await googleCalendarService.getEvents(
          context.userId,
          startDate,
          endDate,
          params.calendarId
        );

        const formattedEvents = events.map(event => {
          const startTime = event.start.dateTime || event.start.date;
          const endTime = event.end.dateTime || event.end.date;
          
          return {
            id: event.id,
            title: event.summary,
            location: event.location || null,
            startTime: startTime,
            endTime: endTime,
            isAllDay: !event.start.dateTime,
            attendeeCount: event.attendees?.length || 0
          };
        });

        return {
          success: true,
          events: formattedEvents,
          count: formattedEvents.length,
          dateRange: {
            start: params.startDate,
            end: params.endDate
          },
          message: formattedEvents.length > 0 
            ? `Found ${formattedEvents.length} event(s) on your calendar.`
            : "No events found in this date range."
        };
      } catch (error: any) {
        console.error('Error listing calendar events:', error);
        if (error.message?.includes('No Google Calendar connection')) {
          return {
            success: false,
            events: [],
            message: "Google Calendar is not connected. Please go to Settings > Integrations to connect your Google Calendar."
          };
        }
        throw new Error('Failed to fetch calendar events');
      }
    }
  },

  {
    name: "get_google_calendar_event",
    description: "GET DETAILS OF A SPECIFIC CALENDAR EVENT - Use when user asks for details about a particular meeting or event by ID. Returns full event details including attendees, description, and location.",
    parameters: {
      type: "object",
      properties: {
        eventId: { type: "string", description: "The Google Calendar event ID" },
        calendarId: { type: "string", description: "Optional: Specific calendar ID. Defaults to user's primary calendar." }
      },
      required: ["eventId"]
    },
    execute: async (params, context) => {
      try {
        const event = await googleCalendarService.getEvent(
          context.userId,
          params.eventId,
          params.calendarId
        );

        return {
          success: true,
          event: {
            id: event.id,
            title: event.summary,
            description: event.description || null,
            location: event.location || null,
            startTime: event.start.dateTime || event.start.date,
            endTime: event.end.dateTime || event.end.date,
            isAllDay: !event.start.dateTime,
            attendeeCount: event.attendees?.length || 0,
            status: event.status
          },
          message: `Event details for "${event.summary}"`
        };
      } catch (error: any) {
        console.error('Error getting calendar event:', error);
        if (error.message?.includes('No Google Calendar connection')) {
          return {
            success: false,
            event: null,
            message: "Google Calendar is not connected. Please go to Settings > Integrations to connect your Google Calendar."
          };
        }
        throw new Error('Failed to fetch calendar event');
      }
    }
  },

  // Google Calendar Integration - Writing Events
  {
    name: "create_google_calendar_event",
    description: "CREATE A NEW EVENT ON USER'S GOOGLE CALENDAR - Use when user wants to schedule a meeting, add an event, or block time on their calendar. IMPORTANT: Always check for conflicts first using list_google_calendar_events before creating. Ask for confirmation before creating events with attendees as it will send invitations.",
    parameters: {
      type: "object",
      properties: {
        summary: { type: "string", description: "Title/name of the event" },
        description: { type: "string", description: "Optional: Description or notes for the event" },
        location: { type: "string", description: "Optional: Location of the event" },
        startDateTime: { type: "string", description: "Start date and time in ISO 8601 format (e.g., '2025-01-15T14:00:00'). For all-day events, use just the date (e.g., '2025-01-15')." },
        endDateTime: { type: "string", description: "End date and time in ISO 8601 format. For all-day events, use the day after (e.g., '2025-01-16' for a one-day event on Jan 15)." },
        attendees: { 
          type: "array", 
          items: { type: "string" },
          description: "Optional: Array of email addresses to invite to the event. Use with caution as this sends actual invitations." 
        },
        calendarId: { type: "string", description: "Optional: Specific calendar ID. Defaults to user's primary calendar." }
      },
      required: ["summary", "startDateTime", "endDateTime"]
    },
    execute: async (params, context) => {
      try {
        const userTimezone = context.userTimezone || 'UTC';
        
        // Determine if this is an all-day event (no time component)
        const isAllDay = !params.startDateTime.includes('T');
        
        const eventData: any = {
          summary: params.summary,
          description: params.description,
          location: params.location
        };

        if (isAllDay) {
          eventData.start = { date: params.startDateTime };
          eventData.end = { date: params.endDateTime };
        } else {
          // Format datetime properly - only add seconds if not already present
          // ISO 8601 format: YYYY-MM-DDTHH:MM:SS or with timezone
          const formatDateTime = (dt: string) => {
            if (dt.includes('Z') || dt.includes('+') || dt.includes('-', 10)) {
              return dt; // Already has timezone info
            }
            // Check if seconds are missing (format is HH:MM without SS)
            const timePart = dt.split('T')[1];
            if (timePart && (timePart.match(/:/g) || []).length === 1) {
              return dt + ':00'; // Add seconds if only HH:MM
            }
            return dt; // Already has seconds
          };
          
          eventData.start = { 
            dateTime: formatDateTime(params.startDateTime),
            timeZone: userTimezone 
          };
          eventData.end = { 
            dateTime: formatDateTime(params.endDateTime),
            timeZone: userTimezone 
          };
        }

        if (params.attendees && params.attendees.length > 0) {
          eventData.attendees = params.attendees.map((email: string) => ({ email }));
        }

        const event = await googleCalendarService.createEvent(
          context.userId,
          eventData,
          params.calendarId
        );

        return {
          success: true,
          event: {
            id: event.id,
            title: event.summary,
            startTime: event.start.dateTime || event.start.date,
            endTime: event.end.dateTime || event.end.date
          },
          message: `Successfully created "${params.summary}" on your calendar.${params.attendees?.length ? ` Invitations sent to ${params.attendees.length} attendee(s).` : ''}`
        };
      } catch (error: any) {
        console.error('Error creating calendar event:', error);
        if (error.message?.includes('No Google Calendar connection')) {
          return {
            success: false,
            event: null,
            message: "Google Calendar is not connected. Please go to Settings > Integrations to connect your Google Calendar."
          };
        }
        throw new Error('Failed to create calendar event');
      }
    }
  },

  {
    name: "update_google_calendar_event",
    description: "UPDATE AN EXISTING EVENT ON USER'S GOOGLE CALENDAR - Use when user wants to reschedule, rename, or modify a meeting. Requires the event ID which can be obtained from list_google_calendar_events. Only provide fields that need to be changed.",
    parameters: {
      type: "object",
      properties: {
        eventId: { type: "string", description: "The Google Calendar event ID to update" },
        summary: { type: "string", description: "Optional: New title/name for the event" },
        description: { type: "string", description: "Optional: New description for the event" },
        location: { type: "string", description: "Optional: New location for the event" },
        startDateTime: { type: "string", description: "Optional: New start date and time in ISO 8601 format" },
        endDateTime: { type: "string", description: "Optional: New end date and time in ISO 8601 format" },
        attendees: { 
          type: "array", 
          items: { type: "string" },
          description: "Optional: New list of attendee email addresses (replaces existing attendees)" 
        },
        calendarId: { type: "string", description: "Optional: Specific calendar ID. Defaults to user's primary calendar." }
      },
      required: ["eventId"]
    },
    execute: async (params, context) => {
      try {
        const userTimezone = context.userTimezone || 'UTC';
        
        const updates: any = {};
        
        if (params.summary) updates.summary = params.summary;
        if (params.description) updates.description = params.description;
        if (params.location) updates.location = params.location;
        
        // Format datetime properly - only add seconds if not already present
        const formatDateTime = (dt: string) => {
          if (dt.includes('Z') || dt.includes('+') || dt.includes('-', 10)) {
            return dt; // Already has timezone info
          }
          const timePart = dt.split('T')[1];
          if (timePart && (timePart.match(/:/g) || []).length === 1) {
            return dt + ':00'; // Add seconds if only HH:MM
          }
          return dt; // Already has seconds
        };
        
        if (params.startDateTime) {
          const isAllDay = !params.startDateTime.includes('T');
          if (isAllDay) {
            updates.start = { date: params.startDateTime };
          } else {
            updates.start = { 
              dateTime: formatDateTime(params.startDateTime),
              timeZone: userTimezone 
            };
          }
        }
        
        if (params.endDateTime) {
          const isAllDay = !params.endDateTime.includes('T');
          if (isAllDay) {
            updates.end = { date: params.endDateTime };
          } else {
            updates.end = { 
              dateTime: formatDateTime(params.endDateTime),
              timeZone: userTimezone 
            };
          }
        }
        
        if (params.attendees) {
          updates.attendees = params.attendees.map((email: string) => ({ email }));
        }

        const event = await googleCalendarService.updateEvent(
          context.userId,
          params.eventId,
          updates,
          params.calendarId
        );

        return {
          success: true,
          event: {
            id: event.id,
            title: event.summary,
            startTime: event.start.dateTime || event.start.date,
            endTime: event.end.dateTime || event.end.date
          },
          message: `Successfully updated "${event.summary}".`
        };
      } catch (error: any) {
        console.error('Error updating calendar event:', error);
        if (error.message?.includes('No Google Calendar connection')) {
          return {
            success: false,
            event: null,
            message: "Google Calendar is not connected. Please go to Settings > Integrations to connect your Google Calendar."
          };
        }
        throw new Error('Failed to update calendar event');
      }
    }
  },

  {
    name: "delete_google_calendar_event",
    description: "DELETE AN EVENT FROM USER'S GOOGLE CALENDAR - Use when user wants to cancel or remove a meeting. IMPORTANT: Always confirm with the user before deleting, especially for events with attendees as this will send cancellation notices.",
    parameters: {
      type: "object",
      properties: {
        eventId: { type: "string", description: "The Google Calendar event ID to delete" },
        calendarId: { type: "string", description: "Optional: Specific calendar ID. Defaults to user's primary calendar." }
      },
      required: ["eventId"]
    },
    execute: async (params, context) => {
      try {
        const result = await googleCalendarService.deleteEvent(
          context.userId,
          params.eventId,
          params.calendarId
        );

        return {
          success: true,
          message: "Event has been deleted from your calendar."
        };
      } catch (error: any) {
        console.error('Error deleting calendar event:', error);
        if (error.message?.includes('No Google Calendar connection')) {
          return {
            success: false,
            message: "Google Calendar is not connected. Please go to Settings > Integrations to connect your Google Calendar."
          };
        }
        throw new Error('Failed to delete calendar event');
      }
    }
  },

  {
    name: "list_google_calendars",
    description: "LIST USER'S AVAILABLE GOOGLE CALENDARS - Use when user wants to know which calendars they have access to or when they need to specify a particular calendar for creating/viewing events.",
    parameters: {
      type: "object",
      properties: {},
      required: []
    },
    execute: async (params, context) => {
      try {
        const calendars = await googleCalendarService.listCalendars(context.userId);

        return {
          success: true,
          calendars: calendars.map(cal => ({
            id: cal.id,
            name: cal.summary,
            description: cal.description || null,
            isPrimary: cal.primary || false,
            accessRole: cal.accessRole,
            color: cal.backgroundColor
          })),
          count: calendars.length,
          message: `Found ${calendars.length} calendar(s).`
        };
      } catch (error: any) {
        console.error('Error listing calendars:', error);
        if (error.message?.includes('No Google Calendar connection')) {
          return {
            success: false,
            calendars: [],
            message: "Google Calendar is not connected. Please go to Settings > Integrations to connect your Google Calendar."
          };
        }
        throw new Error('Failed to list calendars');
      }
    }
  },

  // Gmail Integration - Email Tools
  {
    name: "list_emails",
    description: "LIST USER'S RECENT EMAILS FROM GMAIL - Use when user asks about their emails, inbox, or recent messages. Returns a list of recent emails with subject, sender, date, and a short preview. IMPORTANT: If Gmail is not connected, guide them to Settings > Integrations to reconnect their Google account with email permissions.",
    parameters: {
      type: "object",
      properties: {
        maxResults: { type: "number", description: "Number of emails to return (default 10, max 20)" },
        query: { type: "string", description: "Optional Gmail search query to filter emails (e.g., 'from:john@example.com', 'subject:invoice', 'is:unread', 'after:2026/02/01')" },
        unreadOnly: { type: "boolean", description: "If true, only show unread emails" }
      },
      required: []
    },
    execute: async (params, context) => {
      try {
        const { gmailService } = await import('./gmail-service');
        const maxResults = Math.min(params.maxResults || 10, 20);
        let query = params.query || '';
        if (params.unreadOnly) {
          query = query ? `${query} is:unread` : 'is:unread';
        }

        const emails = await gmailService.listEmails(context.userId, { maxResults, query });

        const formattedEmails = emails.map(email => ({
          id: email.id,
          subject: email.subject,
          from: email.from,
          date: email.date,
          preview: email.snippet,
          isRead: email.isRead
        }));

        return {
          success: true,
          emails: formattedEmails,
          count: formattedEmails.length,
          message: formattedEmails.length > 0
            ? `Found ${formattedEmails.length} email(s).`
            : "No emails found matching your criteria."
        };
      } catch (error: any) {
        console.error('[AI Tool] list_emails error:', error?.message || error);
        return { success: false, emails: [], message: classifyGmailError(error) };
      }
    }
  },
  {
    name: "read_email",
    description: "READ THE FULL CONTENT OF A SPECIFIC EMAIL - Use when user wants to read a specific email. Requires the email ID from list_emails or search_emails results. IMPORTANT: You MUST use the exact 'id' field value returned by list_emails or search_emails. Do NOT fabricate or guess email IDs. If you don't have the ID, use search_emails first to find it. ALWAYS provide fallbackSubject and fallbackFrom when you know them from prior search results - these enable automatic recovery if the ID lookup fails.",
    parameters: {
      type: "object",
      properties: {
        emailId: { type: "string", description: "The exact email ID from list_emails or search_emails results. Must be the literal 'id' field value." },
        fallbackSubject: { type: "string", description: "Optional: email subject to search for if the ID lookup fails" },
        fallbackFrom: { type: "string", description: "Optional: sender name/address to search for if the ID lookup fails" }
      },
      required: ["emailId"]
    },
    execute: async (params, context) => {
      try {
        const { gmailService } = await import('./gmail-service');
        const email = await gmailService.getEmail(context.userId, params.emailId);

        if (!email) {
          return { success: false, message: "Email not found." };
        }

        return {
          success: true,
          email: {
            id: email.id,
            subject: email.subject,
            from: email.from,
            to: email.to,
            date: email.date,
            body: email.body,
            isRead: email.isRead
          },
          message: `Email from ${email.from}: "${email.subject}"`
        };
      } catch (error: any) {
        console.error('[AI Tool] read_email error:', error?.message || error);
        const errMsg = (error?.message || '').toLowerCase();
        if (errMsg.includes('not found') && (params.fallbackSubject || params.fallbackFrom)) {
          try {
            const { gmailService } = await import('./gmail-service');
            const queryParts: string[] = [];
            if (params.fallbackFrom) queryParts.push(`from:${params.fallbackFrom}`);
            if (params.fallbackSubject) queryParts.push(`subject:${params.fallbackSubject}`);
            console.log(`[AI Tool] read_email fallback search: ${queryParts.join(' ')}`);
            const results = await gmailService.listEmails(context.userId, { maxResults: 3, query: queryParts.join(' ') });
            if (results.length > 0) {
              const match = results[0];
              const fullEmail = await gmailService.getEmail(context.userId, match.id);
              if (fullEmail) {
                return {
                  success: true,
                  email: {
                    id: fullEmail.id,
                    subject: fullEmail.subject,
                    from: fullEmail.from,
                    to: fullEmail.to,
                    date: fullEmail.date,
                    body: fullEmail.body,
                    isRead: fullEmail.isRead
                  },
                  message: `Email from ${fullEmail.from}: "${fullEmail.subject}" (found via search fallback)`
                };
              }
            }
          } catch (fallbackError: any) {
            console.error('[AI Tool] read_email fallback search failed:', fallbackError?.message);
          }
        }
        return { success: false, message: classifyGmailError(error) };
      }
    }
  },
  {
    name: "send_email",
    description: "SEND AN EMAIL FROM USER'S GMAIL ACCOUNT - Use when user wants to send an email. IMPORTANT: Always confirm the recipient, subject, and message content with the user before sending. Ask for each piece of information one at a time if not provided.",
    parameters: {
      type: "object",
      properties: {
        to: { type: "string", description: "Recipient email address" },
        subject: { type: "string", description: "Email subject line" },
        body: { type: "string", description: "Email body text (plain text)" },
        cc: { type: "string", description: "Optional CC email address(es), comma-separated" },
        bcc: { type: "string", description: "Optional BCC email address(es), comma-separated" }
      },
      required: ["to", "subject", "body"]
    },
    execute: async (params, context) => {
      try {
        const { gmailService } = await import('./gmail-service');
        const result = await gmailService.sendEmail(context.userId, {
          to: params.to,
          subject: params.subject,
          body: params.body,
          cc: params.cc,
          bcc: params.bcc
        });

        return {
          success: true,
          messageId: result.id,
          message: `Email sent successfully to ${params.to} with subject "${params.subject}".`
        };
      } catch (error: any) {
        console.error('[AI Tool] send_email error:', error?.message || error);
        return { success: false, message: classifyGmailError(error) };
      }
    }
  },
  {
    name: "search_emails",
    description: "SEARCH USER'S GMAIL FOR SPECIFIC EMAILS - Use when user wants to find specific emails by sender, subject, date range, or keywords. Uses Gmail's search syntax for powerful filtering.",
    parameters: {
      type: "object",
      properties: {
        query: { type: "string", description: "Gmail search query. Examples: 'from:john@example.com', 'subject:meeting notes', 'has:attachment', 'after:2026/01/01 before:2026/02/01', 'is:starred', 'label:important'" },
        maxResults: { type: "number", description: "Number of results to return (default 10, max 20)" }
      },
      required: ["query"]
    },
    execute: async (params, context) => {
      try {
        const { gmailService } = await import('./gmail-service');
        const maxResults = Math.min(params.maxResults || 10, 20);
        const emails = await gmailService.listEmails(context.userId, { maxResults, query: params.query });

        const formattedEmails = emails.map(email => ({
          id: email.id,
          subject: email.subject,
          from: email.from,
          date: email.date,
          preview: email.snippet,
          isRead: email.isRead
        }));

        return {
          success: true,
          emails: formattedEmails,
          count: formattedEmails.length,
          query: params.query,
          message: formattedEmails.length > 0
            ? `Found ${formattedEmails.length} email(s) matching "${params.query}".`
            : `No emails found matching "${params.query}".`
        };
      } catch (error: any) {
        console.error('[AI Tool] search_emails error:', error?.message || error);
        return { success: false, emails: [], message: classifyGmailError(error) };
      }
    }
  },

  {
    name: "send_sms",
    description: "TEXT THE SIGNED-IN USER VIA SMS - Use when the user asks you to text them, SMS them, or send them a text message (e.g. \"text me hi\", \"sms me the summary\"). Sends to the current user's own phone number on file in Settings → Profile. This tool can ONLY send to the signed-in user — it cannot be used to text other people or arbitrary numbers. IMPORTANT: When this tool returns success:false, relay the returned `message` to the user verbatim — it already contains the specific reason and the concrete next step (e.g. add phone in Settings → Profile, ask admin to verify the number in Twilio, ask admin to set the from-number). Do NOT paraphrase it as a generic \"technical issue\".",
    parameters: {
      type: "object",
      properties: {
        message: { type: "string", description: "The SMS message body to send to the signed-in user." }
      },
      required: ["message"]
    },
    execute: async (params, context) => {
      try {
        if (!params?.message || typeof params.message !== 'string' || !params.message.trim()) {
          return { success: false, message: "Please provide a message to text." };
        }

        const user = await storage.getUser(context.userId);
        if (!user) {
          return { success: false, message: "Could not find your user record." };
        }

        const rawPhone = (user.phoneNumber || '').trim();
        if (!rawPhone) {
          return { success: false, message: "You don't have a phone number saved yet. Add your phone number in Settings → Profile, then ask me to text you again." };
        }

        const { sendSMS, normalizePhoneNumber, getTwilioClient } = await import('./twilio-sms-service');

        let normalized: string;
        try {
          normalized = normalizePhoneNumber(rawPhone);
        } catch {
          return { success: false, message: "The phone number on your profile doesn't look valid. Update it in Settings → Profile and try again." };
        }

        const e164Regex = /^\+[1-9]\d{1,14}$/;
        if (!e164Regex.test(normalized)) {
          return { success: false, message: "The phone number on your profile doesn't look valid. Update it in Settings → Profile and try again." };
        }

        try {
          await getTwilioClient();
        } catch (err: any) {
          console.error('[AI Tool] send_sms: Twilio not configured:', err?.message || err);
          return { success: false, message: "SMS isn't configured on this server right now (Twilio credentials are missing). Please ask your administrator to connect Twilio." };
        }

        try {
          await sendSMS(normalized, params.message);
          console.log(`[AI Tool] send_sms: sent to user ${context.userId}, len=${params.message.length}`);
          return { success: true, message: `Texted you: "${params.message}"` };
        } catch (error: any) {
          const code = error?.code;
          const status = error?.status;
          const moreInfo = error?.moreInfo;
          const rawMsg: string = error?.message || 'unknown error';
          console.error('[AI Tool] send_sms error:', { code, status, moreInfo, message: rawMsg });

          if (code === 'TWILIO_NO_FROM_NUMBER' || /phone number not configured/i.test(rawMsg)) {
            return { success: false, message: "SMS isn't fully configured — there's no Twilio sending number set up. Please ask your administrator to set the Twilio phone number." };
          }
          if (code === 21608) {
            return { success: false, message: "I can't text you yet because your number isn't verified on this Twilio account. An admin needs to verify it in the Twilio console (or upgrade the Twilio account out of trial mode), then try again." };
          }
          if (code === 21211 || code === 21614) {
            return { success: false, message: "The phone number on your profile isn't a valid mobile number Twilio can reach. Update it in Settings → Profile and try again." };
          }
          if (code === 21610) {
            return { success: false, message: "Your number has unsubscribed from SMS from this sender. Text START to the Twilio number to opt back in, then try again." };
          }
          if (code === 20003) {
            return { success: false, message: "SMS credentials are invalid (Twilio auth failed). Please ask your administrator to reconnect Twilio." };
          }
          const codeSuffix = code ? ` (Twilio error ${code})` : '';
          return { success: false, message: `I couldn't send the SMS${codeSuffix}: ${rawMsg}. Please share this with your administrator.` };
        }
      } catch (error: any) {
        console.error('[AI Tool] send_sms outer error:', error?.message || error);
        return { success: false, message: `I couldn't send the SMS: ${error?.message || 'unknown error'}. Please share this with your administrator.` };
      }
    }
  },

  // Google Chat Tools
  {
    name: "list_chat_spaces",
    description: "LIST USER'S GOOGLE CHAT SPACES - Shows all Google Chat spaces (rooms, group chats, and direct messages) the user is a member of. Use when the user wants to see their chat rooms or find a specific space to send a message to.",
    parameters: {
      type: "object",
      properties: {}
    },
    execute: async (params, context) => {
      try {
        const { googleChatService } = await import('./google-chat-service');
        const spaces = await googleChatService.listSpaces(context.userId);
        return {
          success: true,
          spaces: spaces.map(s => ({
            spaceName: s.name,
            displayName: s.displayName,
            type: s.type
          })),
          count: spaces.length,
          message: spaces.length > 0
            ? `Found ${spaces.length} chat space(s).`
            : 'No chat spaces found.'
        };
      } catch (error: any) {
        console.error('[AI Tool] list_chat_spaces error:', error?.message || error);
        return { success: false, message: error?.message || 'Failed to list chat spaces.' };
      }
    }
  },
  {
    name: "send_chat_message",
    description: "SEND A GOOGLE CHAT MESSAGE - Sends a message in Google Chat. Can send to a specific space/room by spaceName, OR send a direct message to someone by their email address. IMPORTANT: Always confirm with the user what message to send before sending. Use list_chat_spaces first if the user wants to see available spaces.",
    parameters: {
      type: "object",
      properties: {
        spaceName: { type: "string", description: "The space resource name to send to (e.g., 'spaces/AAAA...'). Get this from list_chat_spaces results. Either spaceName or recipientEmail is required." },
        recipientEmail: { type: "string", description: "Email address of the person to send a direct message to. Use this for DMs instead of spaceName. Either spaceName or recipientEmail is required." },
        message: { type: "string", description: "The message text to send." }
      },
      required: ["message"]
    },
    execute: async (params, context) => {
      try {
        const { googleChatService } = await import('./google-chat-service');

        if (!params.spaceName && !params.recipientEmail) {
          return { success: false, message: "Please provide either a space name (from list_chat_spaces) or a recipient email address." };
        }

        console.log(`[AI Tool] send_chat_message: userId=${context.userId}, spaceName="${params.spaceName || 'N/A'}", recipientEmail="${params.recipientEmail || 'N/A'}", messageLen=${params.message?.length || 0}`);

        let result;
        if (params.recipientEmail) {
          result = await googleChatService.sendDirectMessage(context.userId, params.recipientEmail, params.message);
        } else {
          if (!params.spaceName?.startsWith('spaces/')) {
            console.warn(`[AI Tool] send_chat_message: spaceName "${params.spaceName}" does not look like a valid space resource name (should start with "spaces/")`);
            return { success: false, message: `Invalid spaceName "${params.spaceName}". You must call list_chat_spaces first and use the exact spaceName value (starts with "spaces/..."). Do NOT use the display name.` };
          }
          result = await googleChatService.sendMessage(context.userId, params.spaceName, params.message);
        }

        console.log(`[AI Tool] send_chat_message: SUCCESS, messageId=${result.name}`);
        return {
          success: true,
          messageId: result.name,
          message: `Message sent successfully${params.recipientEmail ? ` to ${params.recipientEmail}` : ''}.`
        };
      } catch (error: any) {
        console.error('[AI Tool] send_chat_message FAILED:', error?.message || error);
        return { success: false, message: error?.message || 'Failed to send chat message.' };
      }
    }
  },

  // Navigation Tools for Voice AI
  {
    name: "navigate_to_page",
    description: "NAVIGATE USER TO A PAGE IN THE APP - Use when user says things like 'go to my todos', 'show me the dashboard', 'open the scorecard', 'take me to issues', 'show my goals', 'go home', 'take me to my homepage'. Returns a navigation action that the frontend will execute. Available pages: dashboard/home/my-day-zero (the user's personal dashboard), todos, goals, issues, meetings, scorecard, settings, process-maps, knowledge-base, activity-feed, people-analyzer, mission-vision-values.",
    parameters: {
      type: "object",
      properties: {
        page: { 
          type: "string", 
          description: "The page to navigate to. Options: dashboard (user's My Day Zero page), home, my-day-zero, todos, goals, issues, meetings, scorecard, settings, process-maps, knowledge-base, activity-feed, people-analyzer, mission-vision-values",
          enum: ["dashboard", "home", "my-day-zero", "todos", "goals", "issues", "meetings", "scorecard", "settings", "process-maps", "knowledge-base", "activity-feed", "people-analyzer", "mission-vision-values"]
        }
      },
      required: ["page"]
    },
    execute: async (params, context) => {
      // Map page names to routes - dashboard/home/my-day-zero all go to the user's personal dashboard
      const pageRoutes: Record<string, string> = {
        "dashboard": "/my-day-zero",
        "home": "/my-day-zero",
        "my-day-zero": "/my-day-zero",
        "todos": "/todos",
        "goals": "/goals",
        "issues": "/issues",
        "meetings": "/meetings",
        "scorecard": "/scorecard",
        "settings": "/settings",
        "process-maps": "/process-maps",
        "knowledge-base": "/knowledge-base",
        "activity-feed": "/activity",
        "people-analyzer": "/people-analyzer",
        "mission-vision-values": "/mission-vision-values"
      };

      const route = pageRoutes[params.page];
      if (!route) {
        return {
          success: false,
          action: "navigate",
          message: `Unknown page: ${params.page}. Available pages: ${Object.keys(pageRoutes).join(', ')}`
        };
      }

      return {
        success: true,
        action: "navigate",
        route,
        message: `Navigating to ${params.page}.`
      };
    }
  },

  {
    name: "search_and_navigate",
    description: "SEARCH FOR AND NAVIGATE TO A SPECIFIC ITEM - Use when user asks to 'go to this todo', 'show me the issue about X', 'open the goal for Y', 'find and open Z'. Searches todos, issues, goals, and meetings by name/title and returns navigation details. Examples: 'show me the todo about website redesign', 'go to the marketing strategy issue', 'open the Q4 sales goal'.",
    parameters: {
      type: "object",
      properties: {
        query: { 
          type: "string", 
          description: "Search query - the name or description of the item to find" 
        },
        entityType: { 
          type: "string", 
          description: "Optional: Type of entity to search. If not specified, searches all types.",
          enum: ["todo", "issue", "goal", "meeting", "all"]
        }
      },
      required: ["query"]
    },
    execute: async (params, context) => {
      const query = params.query.toLowerCase().trim();
      const searchType = params.entityType || "all";
      
      interface SearchResult {
        type: string;
        id: string;
        title: string;
        route: string;
        score: number;
        teamName?: string;
      }
      
      const results: SearchResult[] = [];

      // Get user's teams for filtering
      const userTeams = await storage.getUserTeams(context.userId, context.companyId);
      const teamIds = userTeams.map((t: any) => t.id);

      // Search todos
      if (searchType === "all" || searchType === "todo") {
        for (const teamId of teamIds) {
          const todos = await storage.getTodosByTeam(teamId);
          const team = userTeams.find((t: any) => t.id === teamId);
          for (const todo of todos) {
            const titleLower = todo.title?.toLowerCase() || '';
            const descLower = todo.description?.toLowerCase() || '';
            if (titleLower.includes(query) || descLower.includes(query)) {
              const score = titleLower.startsWith(query) ? 100 : titleLower.includes(query) ? 80 : 60;
              results.push({
                type: "todo",
                id: todo.id.toString(),
                title: todo.title,
                route: `/todos/${todo.id}`,
                score,
                teamName: team?.name
              });
            }
          }
        }
      }

      // Search issues
      if (searchType === "all" || searchType === "issue") {
        for (const teamId of teamIds) {
          const issues = await storage.getIssuesByTeam(teamId);
          const team = userTeams.find((t: any) => t.id === teamId);
          for (const issue of issues) {
            const titleLower = issue.title?.toLowerCase() || '';
            const descLower = issue.description?.toLowerCase() || '';
            if (titleLower.includes(query) || descLower.includes(query)) {
              const score = titleLower.startsWith(query) ? 100 : titleLower.includes(query) ? 80 : 60;
              results.push({
                type: "issue",
                id: issue.id.toString(),
                title: issue.title,
                route: `/issues/${issue.id}`,
                score,
                teamName: team?.name
              });
            }
          }
        }
      }

      // Search goals
      if (searchType === "all" || searchType === "goal") {
        for (const teamId of teamIds) {
          const goals = await storage.getGoalsByTeam(teamId);
          const team = userTeams.find((t: any) => t.id === teamId);
          for (const goal of goals) {
            const titleLower = goal.title?.toLowerCase() || '';
            const descLower = goal.description?.toLowerCase() || '';
            if (titleLower.includes(query) || descLower.includes(query)) {
              const score = titleLower.startsWith(query) ? 100 : titleLower.includes(query) ? 80 : 60;
              results.push({
                type: "goal",
                id: goal.id.toString(),
                title: goal.title,
                route: `/goals/${goal.id}`,
                score,
                teamName: team?.name
              });
            }
          }
        }
      }

      // Search meetings
      if (searchType === "all" || searchType === "meeting") {
        for (const teamId of teamIds) {
          const meetings = await storage.getMeetingsByTeam(teamId);
          const team = userTeams.find((t: any) => t.id === teamId);
          for (const meeting of meetings) {
            const titleLower = meeting.title?.toLowerCase() || '';
            if (titleLower.includes(query)) {
              const score = titleLower.startsWith(query) ? 100 : 80;
              results.push({
                type: "meeting",
                id: meeting.id.toString(),
                title: meeting.title,
                route: `/meetings/${meeting.id}`,
                score,
                teamName: team?.name
              });
            }
          }
        }
      }

      // Sort by score descending
      results.sort((a, b) => b.score - a.score);

      if (results.length === 0) {
        return {
          success: false,
          action: "navigate",
          message: `No ${searchType === 'all' ? 'items' : searchType + 's'} found matching "${params.query}".`
        };
      }

      // Return the best match
      const bestMatch = results[0];
      const otherMatches = results.slice(1, 4);

      return {
        success: true,
        action: "navigate",
        route: bestMatch.route,
        entityType: bestMatch.type,
        entityId: bestMatch.id,
        entityTitle: bestMatch.title,
        teamName: bestMatch.teamName,
        otherMatches: otherMatches.length > 0 ? otherMatches.map(m => ({
          type: m.type,
          title: m.title,
          teamName: m.teamName
        })) : undefined,
        message: `Found ${bestMatch.type}: "${bestMatch.title}"${bestMatch.teamName ? ` in ${bestMatch.teamName}` : ''}. Navigating there now.`
      };
    }
  },
  {
    name: "get_goal_performance",
    description: "GET GOAL AND TEAM PERFORMANCE ANALYTICS - Use when user asks about goal progress, team performance, overdue items, or goal health. Provides comprehensive analytics including: status breakdown, completion rates, overdue goals/milestones/tasks, open issues, and team member performance stats. Can analyze a specific goal or all goals for a team. Examples: 'how are our goals doing', 'what goals are overdue', 'show me team performance', 'analyze goal X', 'which goals are at risk', 'who has the most overdue tasks'.",
    parameters: {
      type: "object",
      properties: {
        teamId: { type: "string", description: "Optional: Team ID to analyze. If not provided, will show team selection options." },
        teamName: { type: "string", description: "Optional: Team name to find and analyze." },
        goalId: { type: "string", description: "Optional: Specific goal ID to analyze in detail." },
        goalTitle: { type: "string", description: "Optional: Goal title to search for and analyze." },
        includeAISummary: { type: "boolean", description: "Optional: If true, includes an AI-generated narrative summary of the analytics. Default is true." }
      },
      required: []
    },
    execute: async (params, context) => {
      try {
        const userTeams = await storage.getTeamsByUser(context.userId, context.companyId);
        
        if (!userTeams || userTeams.length === 0) {
          return {
            success: false,
            message: "You don't have access to any teams."
          };
        }

        let targetTeamId: string | null = null;
        let targetGoalId: string | null = null;

        // Resolve team
        if (params.teamId) {
          const team = userTeams.find((t: any) => t.id === params.teamId);
          if (!team) {
            return {
              success: false,
              message: `Team with ID ${params.teamId} not found or you don't have access to it.`
            };
          }
          targetTeamId = params.teamId;
        } else if (params.teamName) {
          const team = resolveTeamByName(params.teamName, userTeams);
          if (!team) {
            const options = formatTeamOptions(userTeams);
            return {
              success: false,
              message: `Team "${params.teamName}" not found. ${promptTeamSelection(options, " for goal analytics")}`
            };
          }
          targetTeamId = team.id;
        }

        // Resolve goal if provided
        if (params.goalId) {
          targetGoalId = params.goalId;
        } else if (params.goalTitle && targetTeamId) {
          const goals = await storage.getGoalsByTeam(targetTeamId);
          const matchingGoal = goals.find((g: any) => 
            g.title.toLowerCase().includes(params.goalTitle.toLowerCase())
          );
          if (matchingGoal) {
            targetGoalId = matchingGoal.id;
          }
        }

        // If analyzing a specific goal
        if (targetGoalId) {
          const analysis = await getGoalAnalysis(targetGoalId);
          
          if (!analysis) {
            return {
              success: false,
              message: `Goal with ID ${targetGoalId} not found.`
            };
          }

          const includeAI = params.includeAISummary !== false;
          let aiSummary = null;
          
          if (includeAI) {
            try {
              const aiResult = await generateGoalAIAnalysis(analysis);
              aiSummary = aiResult.summary;
            } catch (e) {
              console.error("Error generating AI goal analysis:", e);
            }
          }

          return {
            success: true,
            analysisType: "goal",
            goal: {
              id: analysis.goal.id,
              title: analysis.goal.title,
              description: analysis.goal.description,
              progress: analysis.goal.progress,
              status: analysis.goal.status,
              dueDate: analysis.goal.dueDate
            },
            milestones: {
              total: analysis.milestoneStats.total,
              completed: analysis.milestoneStats.completed,
              overdueCount: analysis.milestoneStats.overdue.length,
              overdue: analysis.milestoneStats.overdue
            },
            tasks: {
              total: analysis.todoStats.total,
              completed: analysis.todoStats.completed,
              overdue: analysis.todoStats.overdue,
              byStatus: analysis.todoStats.byStatus
            },
            issues: analysis.issueStats,
            assigneePerformance: analysis.assigneeStats,
            aiSummary,
            message: aiSummary || `Goal "${analysis.goal.title}" is at ${analysis.goal.progress || 0}% progress with ${analysis.todoStats.completed}/${analysis.todoStats.total} tasks completed and ${analysis.milestoneStats.overdue.length} overdue milestones.`
          };
        }

        // Team-level analysis - need a team selected
        if (!targetTeamId) {
          if (userTeams.length === 1) {
            targetTeamId = userTeams[0].id;
          } else {
            const options = formatTeamOptions(userTeams);
            return {
              success: false,
              message: promptTeamSelection(options, " for goal analytics")
            };
          }
        }

        const analytics = await getTeamGoalAnalytics(targetTeamId, context.companyId);
        const team = userTeams.find((t: any) => t.id === targetTeamId);

        const includeAI = params.includeAISummary !== false;
        let aiSummary = null;
        
        if (includeAI && analytics.totalGoals > 0) {
          try {
            const aiResult = await generateTeamGoalAISummary(analytics);
            aiSummary = aiResult.summary;
          } catch (e) {
            console.error("Error generating AI team summary:", e);
          }
        }

        return {
          success: true,
          analysisType: "team",
          teamName: team?.name,
          summary: {
            totalGoals: analytics.totalGoals,
            completionRate: analytics.completionPercentage,
            statusBreakdown: analytics.statusBreakdown
          },
          atRisk: {
            overdueGoals: analytics.overdueGoals,
            goalsWithOverdueMilestones: analytics.goalsWithOverdueMilestones,
            goalsWithOverdueTodos: analytics.goalsWithOverdueTodos
          },
          issues: {
            totalOpen: analytics.openIssuesCount,
            byGoal: analytics.openIssuesByGoal
          },
          teamPerformance: analytics.teamMemberStats,
          aiSummary,
          message: aiSummary || `Team "${team?.name}" has ${analytics.totalGoals} goals with ${analytics.completionPercentage}% completion rate. ${analytics.overdueGoals.length} goals are overdue and ${analytics.openIssuesCount} issues are open.`
        };
      } catch (error) {
        console.error("Error in get_goal_performance:", error);
        return {
          success: false,
          message: "Failed to retrieve goal analytics. Please try again."
        };
      }
    }
  },
  // ==========================================================================
  // Daily.co Recordings (meeting recordings, transcripts, summaries)
  // ==========================================================================
  {
    name: "search_recordings",
    description: "SEARCH DAILY.CO MEETING RECORDINGS - Full-text search across the user's accessible meeting recordings (room name, AI summary, and transcript). Returns ranked snippets with recording id, room name, date, participants, and a deep link. Use when the user asks about past meetings, what was discussed/decided, or wants to find a recording. Respects permissions: only returns recordings from rooms the user owns or whose team they belong to. ALWAYS provide a date range (startDate/endDate) when the user mentions time (yesterday, last week, etc.). Returns up to `limit` results sorted by relevance.",
    parameters: {
      type: "object",
      properties: {
        query: { type: "string", description: "Natural language query describing what to look for (topic, decision, keyword). Required." },
        startDate: { type: "string", description: "Optional ISO date (YYYY-MM-DD) — only recordings started on/after this date." },
        endDate: { type: "string", description: "Optional ISO date (YYYY-MM-DD) — only recordings started on/before this date." },
        teamId: { type: "string", description: "Optional team ID — restrict to recordings from rooms owned by this team." },
        roomId: { type: "string", description: "Optional room ID — restrict to recordings from this specific room." },
        participant: { type: "string", description: "Optional participant name — only return recordings where this person was present (matched against participants and speakers)." },
        limit: { type: "number", description: "Max number of recordings to return (default 5, max 15)." },
      },
      required: ["query"],
    },
    execute: async (params: any, context: { userId: string; companyId: string; userTimezone?: string }) => {
      try {
        const tz = context.userTimezone || 'UTC';
        const limit = Math.min(Math.max(params.limit ?? 5, 1), 15);
        const startDate = params.startDate ? fromZonedTime(`${params.startDate}T00:00:00`, tz) : undefined;
        const endDate = params.endDate ? fromZonedTime(`${params.endDate}T23:59:59`, tz) : undefined;

        const rows = await getAccessibleRecordings(context.userId, context.companyId, {
          startDate, endDate, teamId: params.teamId, roomId: params.roomId, limit: 200,
        });

        if (rows.length === 0) {
          return { success: true, results: [], count: 0, message: "No accessible recordings match those filters." };
        }

        // Load sessions for summary + participants (batch)
        const sessions = await db
          .select()
          .from(liveMeetingSessions)
          .where(inArray(liveMeetingSessions.recordingId, rows.map(r => r.recording.id)));
        const sessionByRecId = new Map(sessions.map(s => [s.recordingId!, s]));

        const participantFilter = (params.participant || '').toLowerCase().trim();

        const scored: Array<{ rec: any; room: any; session: any; participants: Array<{ id: string; name: string }>; transcript: string; score: number; snippet: string | null }> = [];
        for (const { recording: rec, room } of rows) {
          const session = sessionByRecId.get(rec.id) || null;
          const participants = await resolveParticipantNames(session?.participantIds);
          const transcriptParsed = parseDailyTranscript(rec.transcriptContent);
          if (participantFilter) {
            const matchesParticipant =
              participants.some(p => p.name.toLowerCase().includes(participantFilter)) ||
              transcriptParsed.speakers.some(s => s.toLowerCase().includes(participantFilter));
            if (!matchesParticipant) continue;
          }
          const title = room?.name || 'Untitled meeting';
          const { score, snippet } = rankRecordingMatch(params.query, {
            title,
            summary: session?.summary,
            transcript: transcriptParsed.text,
          });
          if (score <= 0) continue;
          scored.push({ rec, room, session, participants, transcript: transcriptParsed.text, score, snippet });
        }

        scored.sort((a, b) => b.score - a.score);
        const top = scored.slice(0, limit);

        const results = await Promise.all(top.map(async (s) => {
          const xref = await findCrossReferences(`${s.room?.name || ''}\n${s.session?.summary || ''}\n${s.snippet || ''}`, context.companyId);
          return {
            id: s.rec.id,
            title: s.room?.name || 'Untitled meeting',
            date: formatRecordingDate(s.rec.startedAt, tz),
            startedAt: s.rec.startedAt,
            durationSeconds: s.rec.durationSeconds,
            participants: s.participants,
            speakers: parseDailyTranscript(s.rec.transcriptContent).speakers,
            hasSummary: !!s.session?.summary,
            summarySnippet: s.session?.summary ? s.session.summary.substring(0, 220) : null,
            snippet: s.snippet,
            link: buildRecordingDeepLink(s.rec.id),
            mentions: xref,
          };
        }));

        return {
          success: true,
          results,
          count: results.length,
          message: results.length > 0
            ? `Found ${results.length} recording(s) matching "${params.query}". Cite them by title, date, and link.`
            : `No recordings matched "${params.query}". Try a different query or widen the date range.`,
        };
      } catch (error) {
        console.error('search_recordings error:', error);
        return { success: false, results: [], message: "Failed to search recordings." };
      }
    }
  },
  {
    name: "get_recording",
    description: "Get metadata for a single Daily.co meeting recording: title (room name), date, participants, duration, AI summary (if available), speakers, and a deep link. Use after search_recordings to drill into a specific meeting. Respects permissions.",
    parameters: {
      type: "object",
      properties: {
        recordingId: { type: "string", description: "The recording ID returned by search_recordings or find_recordings_about." },
      },
      required: ["recordingId"],
    },
    execute: async (params: any, context: { userId: string; companyId: string; userTimezone?: string }) => {
      try {
        const access = await userCanAccessRecording(params.recordingId, context.userId, context.companyId);
        if (!access.allowed) return { success: false, message: "Recording not found or you don't have access." };
        const rec = access.recording!;
        const room = access.room || null;
        const session = await getLiveSessionForRecording(rec.id);
        const participants = await resolveParticipantNames(session?.participantIds);
        const parsed = parseDailyTranscript(rec.transcriptContent);
        const tz = context.userTimezone || 'UTC';
        return {
          success: true,
          recording: {
            id: rec.id,
            title: room?.name || 'Untitled meeting',
            date: formatRecordingDate(rec.startedAt, tz),
            startedAt: rec.startedAt,
            endedAt: rec.endedAt,
            durationSeconds: rec.durationSeconds,
            status: rec.status,
            transcriptStatus: rec.transcriptStatus,
            hasTranscript: !!rec.transcriptContent,
            transcriptLength: parsed.text.length,
            speakers: parsed.speakers,
            participants,
            summary: session?.summary || null,
            summaryGeneratedAt: session?.summaryGeneratedAt || null,
            link: buildRecordingDeepLink(rec.id),
            videoUrl: rec.videoUrl,
          },
        };
      } catch (error) {
        console.error('get_recording error:', error);
        return { success: false, message: "Failed to get recording." };
      }
    }
  },
  {
    name: "get_recording_transcript",
    description: "Get the speaker-attributed transcript for a Daily.co meeting recording. Long transcripts are paginated — use `offset` (character offset) and `maxChars` to page through. Default page size is ~12000 characters (~3000 tokens). Returns `hasMore` and `nextOffset` for pagination.",
    parameters: {
      type: "object",
      properties: {
        recordingId: { type: "string", description: "The recording ID." },
        offset: { type: "number", description: "Character offset to start from (default 0)." },
        maxChars: { type: "number", description: "Max characters to return in this page (default 12000, max 20000)." },
      },
      required: ["recordingId"],
    },
    execute: async (params: any, context: { userId: string; companyId: string }) => {
      try {
        const access = await userCanAccessRecording(params.recordingId, context.userId, context.companyId);
        if (!access.allowed) return { success: false, message: "Recording not found or you don't have access." };
        const rec = access.recording!;
        if (!rec.transcriptContent) {
          return { success: true, transcript: '', hasMore: false, message: `No transcript available yet (status: ${rec.transcriptStatus || 'pending'}).` };
        }
        const parsed = parseDailyTranscript(rec.transcriptContent);
        const offset = Math.max(0, params.offset ?? 0);
        const maxChars = Math.min(Math.max(params.maxChars ?? 12000, 500), 20000);
        const slice = parsed.text.substring(offset, offset + maxChars);
        const end = offset + slice.length;
        return {
          success: true,
          recordingId: rec.id,
          offset,
          length: slice.length,
          totalLength: parsed.text.length,
          hasMore: end < parsed.text.length,
          nextOffset: end < parsed.text.length ? end : null,
          speakers: parsed.speakers,
          transcript: slice,
        };
      } catch (error) {
        console.error('get_recording_transcript error:', error);
        return { success: false, message: "Failed to get transcript." };
      }
    }
  },
  {
    name: "summarize_recording",
    description: "Return a concise summary of a Daily.co meeting recording. If a stored AI summary exists, returns it. Otherwise generates an on-the-fly summary from the transcript using the LLM (covers key topics, decisions, and action items). Returns 'no transcript' if neither is available.",
    parameters: {
      type: "object",
      properties: {
        recordingId: { type: "string", description: "The recording ID." },
      },
      required: ["recordingId"],
    },
    execute: async (params: any, context: { userId: string; companyId: string; userTimezone?: string }) => {
      try {
        const access = await userCanAccessRecording(params.recordingId, context.userId, context.companyId);
        if (!access.allowed) return { success: false, message: "Recording not found or you don't have access." };
        const rec = access.recording!;
        const session = await getLiveSessionForRecording(rec.id);
        const tz = context.userTimezone || 'UTC';
        const title = access.room?.name || 'Untitled meeting';

        if (session?.summary) {
          return {
            success: true,
            recordingId: rec.id,
            title,
            date: formatRecordingDate(rec.startedAt, tz),
            summary: session.summary,
            source: 'stored',
            link: buildRecordingDeepLink(rec.id),
          };
        }
        if (!rec.transcriptContent) {
          return { success: true, recordingId: rec.id, title, summary: null, source: 'none', message: `No summary or transcript available yet (status: ${rec.transcriptStatus || 'pending'}).` };
        }
        const parsed = parseDailyTranscript(rec.transcriptContent);
        const transcriptForLLM = parsed.text.length > 24000 ? parsed.text.substring(0, 24000) + '\n\n[truncated]' : parsed.text;

        if (!process.env.OPENAI_API_KEY) {
          return { success: true, recordingId: rec.id, title, summary: transcriptForLLM.substring(0, 600), source: 'fallback', message: 'OPENAI_API_KEY not configured; returning transcript excerpt.' };
        }
        const openai = new OpenAI({ apiKey: process.env.OPENAI_API_KEY });
        const completion = await openai.chat.completions.create({
          model: 'gpt-4o-mini',
          temperature: 0.2,
          messages: [
            { role: 'system', content: 'You summarize meeting transcripts concisely. Output 4-8 bullet points covering: key topics, decisions made, and action items (with owners when stated). No preamble.' },
            { role: 'user', content: `Meeting: ${title}\nDate: ${formatRecordingDate(rec.startedAt, tz)}\n\nTranscript:\n${transcriptForLLM}` },
          ],
        });
        const summary = completion.choices[0]?.message?.content?.trim() || '';
        return {
          success: true,
          recordingId: rec.id,
          title,
          date: formatRecordingDate(rec.startedAt, tz),
          summary,
          source: 'generated',
          link: buildRecordingDeepLink(rec.id),
        };
      } catch (error) {
        console.error('summarize_recording error:', error);
        return { success: false, message: "Failed to summarize recording." };
      }
    }
  },
  {
    name: "extract_action_items",
    description: "Extract decisions and action items from a Daily.co meeting recording as STRUCTURED PROPOSALS. Returns an array of `{ title, owner?, dueDate?, type: 'todo'|'issue'|'headline' }` ready for the USER TO CONFIRM. This tool does NOT create anything — after the user confirms, call create_todo / create_issue / create_headline for each one they approve. Always read the proposals back to the user and ask which to create.",
    parameters: {
      type: "object",
      properties: {
        recordingId: { type: "string", description: "The recording ID." },
        maxItems: { type: "number", description: "Max number of action items to extract (default 10, max 20)." },
      },
      required: ["recordingId"],
    },
    execute: async (params: any, context: { userId: string; companyId: string; userTimezone?: string }) => {
      try {
        const access = await userCanAccessRecording(params.recordingId, context.userId, context.companyId);
        if (!access.allowed) return { success: false, message: "Recording not found or you don't have access." };
        const rec = access.recording!;
        const session = await getLiveSessionForRecording(rec.id);
        const tz = context.userTimezone || 'UTC';
        const maxItems = Math.min(Math.max(params.maxItems ?? 10, 1), 20);

        const sourceText = rec.transcriptContent
          ? parseDailyTranscript(rec.transcriptContent).text
          : (session?.summary || '');

        if (!sourceText.trim()) {
          return { success: true, proposals: [], message: `No transcript or summary available for extraction (status: ${rec.transcriptStatus || 'pending'}).` };
        }

        const room = access.room || null;
        const defaultTeamId = room?.teamId || null;
        const defaultTeamName = defaultTeamId
          ? (await storage.getTeam(defaultTeamId))?.name || null
          : null;

        const truncated = sourceText.length > 24000 ? sourceText.substring(0, 24000) + '\n\n[truncated]' : sourceText;

        if (!process.env.OPENAI_API_KEY) {
          return { success: true, proposals: [], message: 'OPENAI_API_KEY not configured; cannot extract action items.' };
        }
        const openai = new OpenAI({ apiKey: process.env.OPENAI_API_KEY });
        const completion = await openai.chat.completions.create({
          model: 'gpt-4o-mini',
          temperature: 0.1,
          response_format: { type: 'json_object' },
          messages: [
            { role: 'system', content: `Extract decisions and action items from a meeting transcript. Output JSON: { "items": [ { "title": string (concise, imperative), "owner": string|null (named person from the transcript), "dueDate": string|null (ISO YYYY-MM-DD if explicitly stated), "type": "todo"|"issue"|"headline" (todo=task; issue=problem/blocker; headline=announcement/decision), "rationale": string (one-line quote/paraphrase from the meeting) } ] }. Up to ${maxItems} items. Skip vague chatter — only include concrete commitments, decisions, or follow-ups.` },
            { role: 'user', content: `Meeting transcript:\n${truncated}` },
          ],
        });
        let parsed: any = {};
        try { parsed = JSON.parse(completion.choices[0]?.message?.content || '{}'); } catch {}
        const items = Array.isArray(parsed.items) ? parsed.items.slice(0, maxItems) : [];

        return {
          success: true,
          recordingId: rec.id,
          title: room?.name || 'Untitled meeting',
          date: formatRecordingDate(rec.startedAt, tz),
          defaultTeamId,
          defaultTeamName,
          proposals: items,
          message: `Extracted ${items.length} proposed action item(s) from "${room?.name || 'this recording'}". These are PROPOSALS ONLY — confirm with the user before creating anything. Use create_todo / create_issue / create_headline for each one they approve. Default team: ${defaultTeamName || '(none — ask the user)'}.`,
        };
      } catch (error) {
        console.error('extract_action_items error:', error);
        return { success: false, message: "Failed to extract action items." };
      }
    }
  },
  {
    name: "find_recordings_about",
    description: "Find meeting recordings that mention a specific topic, goal, metric, or person. Convenience wrapper around search_recordings tuned for 'which meetings discussed X' questions. Returns recordings with cross-references (linked goal/metric/people ids) when names match.",
    parameters: {
      type: "object",
      properties: {
        topic: { type: "string", description: "The topic, goal name, metric name, or person to look for." },
        startDate: { type: "string", description: "Optional YYYY-MM-DD lower bound." },
        endDate: { type: "string", description: "Optional YYYY-MM-DD upper bound." },
        limit: { type: "number", description: "Max recordings (default 5, max 10)." },
      },
      required: ["topic"],
    },
    execute: async (params: any, context: { userId: string; companyId: string; userTimezone?: string }) => {
      try {
        const tz = context.userTimezone || 'UTC';
        const limit = Math.min(Math.max(params.limit ?? 5, 1), 10);
        const startDate = params.startDate ? fromZonedTime(`${params.startDate}T00:00:00`, tz) : undefined;
        const endDate = params.endDate ? fromZonedTime(`${params.endDate}T23:59:59`, tz) : undefined;

        const rows = await getAccessibleRecordings(context.userId, context.companyId, { startDate, endDate, limit: 200 });
        const sessions = rows.length > 0
          ? await db.select().from(liveMeetingSessions).where(inArray(liveMeetingSessions.recordingId, rows.map(r => r.recording.id)))
          : [];
        const sessionByRecId = new Map(sessions.map(s => [s.recordingId!, s]));

        const scored: any[] = [];
        for (const { recording: rec, room } of rows) {
          const session = sessionByRecId.get(rec.id) || null;
          const parsed = parseDailyTranscript(rec.transcriptContent);
          const { score, snippet } = rankRecordingMatch(params.topic, {
            title: room?.name,
            summary: session?.summary,
            transcript: parsed.text,
          });
          if (score <= 0) continue;
          scored.push({ rec, room, session, parsed, score, snippet });
        }
        scored.sort((a, b) => b.score - a.score);
        const top = scored.slice(0, limit);
        const results = await Promise.all(top.map(async (s) => {
          const xref = await findCrossReferences(`${s.room?.name || ''}\n${s.session?.summary || ''}\n${s.snippet || ''}`, context.companyId);
          return {
            id: s.rec.id,
            title: s.room?.name || 'Untitled meeting',
            date: formatRecordingDate(s.rec.startedAt, tz),
            snippet: s.snippet,
            mentions: xref,
            link: buildRecordingDeepLink(s.rec.id),
          };
        }));
        return {
          success: true,
          topic: params.topic,
          results,
          count: results.length,
          message: results.length > 0 ? `Found ${results.length} recording(s) mentioning "${params.topic}".` : `No recordings mention "${params.topic}".`,
        };
      } catch (error) {
        console.error('find_recordings_about error:', error);
        return { success: false, results: [], message: "Failed to find recordings." };
      }
    }
  },
  {
    name: "get_participant_mentions",
    description: "Get speaker-attributed quotes from a specific participant across recent meeting recordings, optionally filtered by topic and date range. Useful for 'what has Alex said about onboarding?' or 'pull what the CEO said in last week's meetings'. Returns short quote snippets with meeting context.",
    parameters: {
      type: "object",
      properties: {
        participant: { type: "string", description: "Participant name (matched case-insensitively against meeting speakers/participants)." },
        topic: { type: "string", description: "Optional topic/keyword to filter quotes by." },
        startDate: { type: "string", description: "Optional YYYY-MM-DD lower bound." },
        endDate: { type: "string", description: "Optional YYYY-MM-DD upper bound." },
        maxQuotes: { type: "number", description: "Max quotes to return (default 10, max 25)." },
      },
      required: ["participant"],
    },
    execute: async (params: any, context: { userId: string; companyId: string; userTimezone?: string }) => {
      try {
        const tz = context.userTimezone || 'UTC';
        const maxQuotes = Math.min(Math.max(params.maxQuotes ?? 10, 1), 25);
        const startDate = params.startDate ? fromZonedTime(`${params.startDate}T00:00:00`, tz) : undefined;
        const endDate = params.endDate ? fromZonedTime(`${params.endDate}T23:59:59`, tz) : undefined;
        const participantNeedle = params.participant.toLowerCase().trim();
        const topicNeedle = (params.topic || '').toLowerCase().trim();

        const rows = await getAccessibleRecordings(context.userId, context.companyId, { startDate, endDate, limit: 100 });
        const quotes: Array<{ recordingId: string; title: string; date: string; speaker: string; text: string; startTime?: string; link: string }> = [];

        // Pre-resolve company users to match the requested participant name to a userId.
        // This powers the fallback path where the transcript lacks speaker attribution.
        const companyUsers = await storage.getUsersByCompany(context.companyId).catch(() => [] as any[]);
        const matchedUsers = (companyUsers as any[])
          .filter(u => u.name && u.name.toLowerCase().includes(participantNeedle))
          .map(u => ({ id: u.id as string, name: u.name as string }));
        const matchedUserIds = new Set(matchedUsers.map(u => u.id));

        const recIds = rows.map(r => r.recording.id);
        const sessions = recIds.length > 0
          ? await db.select().from(liveMeetingSessions).where(inArray(liveMeetingSessions.recordingId, recIds))
          : [];
        const sessionByRecId = new Map(sessions.map(s => [s.recordingId!, s]));

        const presenceOnly: Array<{ recordingId: string; title: string; date: string; speaker: string; link: string; reason: string }> = [];

        for (const { recording: rec, room } of rows) {
          const session = sessionByRecId.get(rec.id);
          const sessionParticipantIds: string[] = Array.isArray(session?.participantIds)
            ? (session!.participantIds as any)
            : [];

          // Pass 1: speaker-attributed transcript matches (primary path).
          let foundInTranscript = false;
          if (rec.transcriptContent) {
            const parsed = parseDailyTranscript(rec.transcriptContent);
            const matchingSegments = parsed.segments.filter(seg => {
              if (!seg.speaker) return false;
              if (!seg.speaker.toLowerCase().includes(participantNeedle)) return false;
              if (topicNeedle && !seg.text.toLowerCase().includes(topicNeedle)) return false;
              return true;
            });
            for (const seg of matchingSegments) {
              foundInTranscript = true;
              quotes.push({
                recordingId: rec.id,
                title: room?.name || 'Untitled meeting',
                date: formatRecordingDate(rec.startedAt, tz),
                speaker: seg.speaker!,
                text: seg.text.length > 400 ? seg.text.substring(0, 400) + '…' : seg.text,
                startTime: seg.startTime,
                link: buildRecordingDeepLink(rec.id),
              });
              if (quotes.length >= maxQuotes) break;
            }
          }
          if (quotes.length >= maxQuotes) break;

          // Fallback: transcript lacked speaker attribution but live session metadata
          // confirms the participant attended. Surface presence so the assistant can
          // still tell the user the meeting is relevant even if it can't quote them.
          if (!foundInTranscript && sessionParticipantIds.some(id => matchedUserIds.has(id))) {
            const matched = matchedUsers.find(u => sessionParticipantIds.includes(u.id));
            presenceOnly.push({
              recordingId: rec.id,
              title: room?.name || 'Untitled meeting',
              date: formatRecordingDate(rec.startedAt, tz),
              speaker: matched?.name || params.participant,
              link: buildRecordingDeepLink(rec.id),
              reason: 'Participant attended this meeting but transcript has no speaker attribution.',
            });
          }
        }

        const presenceTrimmed = presenceOnly.slice(0, maxQuotes);
        return {
          success: true,
          participant: params.participant,
          topic: params.topic || null,
          count: quotes.length,
          quotes,
          presenceOnly: presenceTrimmed,
          message: quotes.length > 0
            ? `Found ${quotes.length} quote(s) from "${params.participant}"${topicNeedle ? ` about "${params.topic}"` : ''}.`
            : presenceTrimmed.length > 0
              ? `No speaker-attributed quotes from "${params.participant}" found, but they attended ${presenceTrimmed.length} accessible meeting(s) (transcript lacks attribution).`
              : `No quotes from "${params.participant}" found${topicNeedle ? ` about "${params.topic}"` : ''} in accessible recordings.`,
        };
      } catch (error) {
        console.error('get_participant_mentions error:', error);
        return { success: false, quotes: [], message: "Failed to get participant mentions." };
      }
    }
  },
  {
    name: "get_integrator_snapshot",
    description: "Get an Integrator-style company health snapshot showing overdue todos, stale goals, open issues, scorecard on/off track metrics, and pulse participation across ALL teams. Use when user asks about overall company health, team accountability, what's falling behind, or wants an Integrator-level view of the organization.",
    parameters: {
      type: "object",
      properties: {},
      required: []
    },
    execute: async (_params: any, context: { userId: string; companyId: string }) => {
      try {
        const snapshot = await getIntegratorSnapshot(context.companyId);
        return {
          success: true,
          ...snapshot
        };
      } catch (error) {
        console.error("Error in get_integrator_snapshot:", error);
        return {
          success: false,
          message: "Failed to retrieve integrator snapshot. Please try again."
        };
      }
    }
  },
  {
    name: "get_meeting_prep",
    description: "Generate a meeting prep briefing for a team OR a list of specific people. Shows overdue todos, stale goals, open issues, recent wins, recent meeting recordings, and synthesized unresolved threads / open questions / prior action items from those recordings. Use when user asks to prepare for a meeting, wants a team briefing, or asks 'prep me for my meeting with X' or 'brief me on Marketing'.",
    parameters: {
      type: "object",
      properties: {
        teamId: { type: "string", description: "The team ID to generate the meeting prep for. Either teamId OR participantIds is required." },
        participantIds: {
          type: "array",
          items: { type: "string" },
          description: "Optional list of user IDs to prep for (e.g., a 1-on-1 or cross-team meeting). When provided, recordings are filtered to those that included at least one of these participants. Use list_company_users first if needed."
        }
      },
      required: []
    },
    execute: async (params: any, context: { userId: string; companyId: string; userTimezone?: string }) => {
      try {
        const tz = context.userTimezone || 'UTC';
        const participantIds: string[] = Array.isArray(params.participantIds) ? params.participantIds.filter((x: any) => typeof x === 'string') : [];
        const hasTeam = !!params.teamId;
        if (!hasTeam && participantIds.length === 0) {
          return { success: false, message: "Provide either a teamId or participantIds (list of user IDs)." };
        }

        const team = hasTeam ? await storage.getTeam(params.teamId) : null;
        if (hasTeam && !team) return { success: false, message: "Team not found" };

        // People-mode: resolve names; team-mode: keep prior behavior
        const peopleNames: Record<string, string> = {};
        if (participantIds.length > 0) {
          await Promise.all(participantIds.map(async (id) => {
            const u = await storage.getUser(id).catch(() => null);
            if (u) peopleNames[u.id] = u.name;
          }));
        }

        const [teamTodos, teamGoals, teamIssues, members] = team ? await Promise.all([
          storage.getTodosByTeam(team.id),
          storage.getGoalsByTeam(team.id),
          storage.getIssuesByTeam(team.id),
          storage.getTeamMembers(team.id),
        ]) : [[], [], [], []] as any;

        // Pull recent recordings — by team if given, else by accessible recordings
        // filtered to those that include any of the requested participants.
        let recRows: Array<{ recording: any; room: any }> = [];
        try {
          recRows = await getAccessibleRecordings(context.userId, context.companyId, {
            teamId: team?.id,
            limit: hasTeam ? 5 : 25,
          });
        } catch (err) {
          console.warn('get_meeting_prep: failed to load recordings:', err);
        }

        const recIds = recRows.map(r => r.recording.id);
        const sessions = recIds.length > 0
          ? await db.select().from(liveMeetingSessions).where(inArray(liveMeetingSessions.recordingId, recIds))
          : [];
        const sessionByRecId = new Map(sessions.map(s => [s.recordingId!, s]));

        // People-mode filter: keep only recordings whose live session includes any of the participantIds
        if (!hasTeam && participantIds.length > 0) {
          recRows = recRows.filter(r => {
            const s = sessionByRecId.get(r.recording.id);
            const ids: string[] = Array.isArray(s?.participantIds) ? (s!.participantIds as any) : [];
            return ids.some(id => participantIds.includes(id));
          });
        }

        const topRecs = recRows.slice(0, 5);
        const recentRecordings = topRecs.slice(0, 3).map(({ recording: rec, room }) => {
          const session = sessionByRecId.get(rec.id);
          const summary = session?.summary || null;
          return {
            id: rec.id,
            title: room?.name || 'Untitled meeting',
            date: formatRecordingDate(rec.startedAt, tz),
            summary: summary ? (summary.length > 240 ? summary.substring(0, 240) + '…' : summary) : null,
            link: buildRecordingDeepLink(rec.id),
          };
        });

        // Synthesize unresolved threads / open questions / prior action items from
        // recent recordings (best-effort, single LLM call over concatenated summaries).
        let synthesis: {
          openThreads: string[];
          openQuestions: string[];
          priorActionItems: Array<{ description: string; owner?: string | null }>;
          recentDecisions: string[];
        } = { openThreads: [], openQuestions: [], priorActionItems: [], recentDecisions: [] };

        try {
          const pieces = topRecs
            .map(({ recording: rec, room }) => {
              const s = sessionByRecId.get(rec.id);
              const summary = s?.summary || '';
              if (!summary) return null;
              const title = room?.name || 'Untitled meeting';
              const when = formatRecordingDate(rec.startedAt, tz);
              return `--- ${title} (${when}) ---\n${summary}`;
            })
            .filter((x): x is string => !!x);

          if (pieces.length > 0 && process.env.OPENAI_API_KEY) {
            const joined = pieces.join('\n\n').slice(0, 8000);
            const openai = new OpenAI({ apiKey: process.env.OPENAI_API_KEY });
            const focus = hasTeam
              ? `the "${team!.name}" team`
              : `a meeting with ${participantIds.map(id => peopleNames[id] || id).join(', ')}`;
            const completion = await openai.chat.completions.create({
              model: 'gpt-4o-mini',
              response_format: { type: 'json_object' },
              messages: [
                {
                  role: 'system',
                  content: `You read short meeting summaries and produce strictly-formatted JSON of unresolved items to surface as meeting prep. Return JSON only — no prose. Schema: {"openThreads": string[], "openQuestions": string[], "priorActionItems": [{"description": string, "owner": string|null}], "recentDecisions": string[]}. Cap each array at 5 items. Be concise (one short sentence per item). Skip anything clearly resolved.`,
                },
                {
                  role: 'user',
                  content: `Prep upcoming meeting for ${focus}. Recent meeting summaries:\n\n${joined}`,
                },
              ],
            });
            const raw = completion.choices?.[0]?.message?.content || '{}';
            try {
              const parsed = JSON.parse(raw);
              synthesis = {
                openThreads: Array.isArray(parsed.openThreads) ? parsed.openThreads.slice(0, 5) : [],
                openQuestions: Array.isArray(parsed.openQuestions) ? parsed.openQuestions.slice(0, 5) : [],
                priorActionItems: Array.isArray(parsed.priorActionItems) ? parsed.priorActionItems.slice(0, 5) : [],
                recentDecisions: Array.isArray(parsed.recentDecisions) ? parsed.recentDecisions.slice(0, 5) : [],
              };
            } catch {
              // ignore parse errors
            }
          }
        } catch (err) {
          console.warn('get_meeting_prep: synthesis failed:', err);
        }

        const now = new Date();
        const overdueTodos = (teamTodos as any[]).filter((t: any) => !t.completed && t.dueDate && new Date(t.dueDate) < now);
        const recentlyCompleted = (teamTodos as any[]).filter((t: any) => {
          if (!t.completed || !t.completedAt) return false;
          return new Date(t.completedAt) >= new Date(now.getTime() - 7 * 24 * 60 * 60 * 1000);
        });
        const sevenDaysAgo = new Date(now.getTime() - 7 * 24 * 60 * 60 * 1000);
        const staleGoals = (teamGoals as any[]).filter((g: any) => g.status !== 'completed' && (!g.updatedAt || new Date(g.updatedAt) < sevenDaysAgo));
        const openIssues = (teamIssues as any[]).filter((i: any) => i.status !== 'closed' && i.status !== 'resolved');

        const memberUsers = await Promise.all((members as any[]).map(async (m: any) => {
          const u = await storage.getUser(m.userId);
          return u ? { id: u.id, name: u.name } : null;
        }));

        const subjectLabel = hasTeam
          ? team!.name
          : (participantIds.map(id => peopleNames[id] || id).join(', ') || 'selected people');

        return {
          success: true,
          mode: hasTeam ? 'team' : 'people',
          teamName: team?.name || null,
          participants: hasTeam ? [] : participantIds.map(id => ({ id, name: peopleNames[id] || 'Unknown' })),
          openTodos: hasTeam ? (teamTodos as any[]).filter((t: any) => !t.completed).length : 0,
          overdueTodos: overdueTodos.slice(0, 5).map((t: any) => ({
            title: t.title,
            assignee: memberUsers.find((u: any) => u?.id === t.assigneeId)?.name || 'Unassigned',
            dueDate: t.dueDate,
          })),
          staleGoals: staleGoals.slice(0, 5).map((g: any) => ({
            title: g.title,
            owner: memberUsers.find((u: any) => u?.id === g.ownerId)?.name || 'Unassigned',
          })),
          openIssues: openIssues.slice(0, 5).map((i: any) => ({
            title: i.title,
            priority: i.priority,
            assignee: memberUsers.find((u: any) => u?.id === i.assigneeId)?.name || 'Unassigned',
          })),
          recentWins: recentlyCompleted.slice(0, 5).map((t: any) => ({
            title: t.title,
            completedBy: memberUsers.find((u: any) => u?.id === t.assigneeId)?.name || 'Someone',
          })),
          recentRecordings,
          openThreads: synthesis.openThreads,
          openQuestions: synthesis.openQuestions,
          priorActionItems: synthesis.priorActionItems,
          recentDecisions: synthesis.recentDecisions,
          suggestedTopics: [
            ...(overdueTodos.length > 0 ? [`${overdueTodos.length} overdue todos need attention`] : []),
            ...(staleGoals.length > 0 ? [`${staleGoals.length} goals haven't been updated in 7+ days`] : []),
            ...(openIssues.length > 3 ? [`${openIssues.length} open issues - consider prioritizing`] : []),
            ...(recentlyCompleted.length > 0 ? [`Celebrate: ${recentlyCompleted.length} todos completed this week`] : []),
            ...(recentRecordings.length > 0 ? [`Review prior decisions from ${recentRecordings.length} recent recording(s) — use summarize_recording or extract_action_items.`] : []),
            ...synthesis.openQuestions.slice(0, 2).map(q => `Open question: ${q}`),
          ],
          message: `Meeting prep for ${subjectLabel}: ${overdueTodos.length} overdue todos, ${staleGoals.length} stale goals, ${openIssues.length} open issues, ${recentlyCompleted.length} recent wins, ${recentRecordings.length} recent recordings.`,
        };
      } catch (error) {
        console.error("Error in get_meeting_prep:", error);
        return { success: false, message: "Failed to generate meeting prep. Please try again." };
      }
    }
  },
  {
    name: "generate_integrator_report",
    description: "Generate a full AI-powered Integrator report with health score (0-100), team-by-team breakdown, priority action items, risks, and wins. This is a comprehensive company-wide analysis. Use when user asks for a detailed health report, wants AI analysis of company performance, or requests Integrator-level recommendations.",
    parameters: {
      type: "object",
      properties: {},
      required: []
    },
    execute: async (_params: any, context: { userId: string; companyId: string }) => {
      try {
        const report = await generateIntegratorReport(context.companyId);
        return {
          success: true,
          ...report
        };
      } catch (error) {
        console.error("Error in generate_integrator_report:", error);
        return {
          success: false,
          message: "Failed to generate integrator report. Please try again."
        };
      }
    }
  },

  // ============================================================================
  // Guided "Update my goals" mode (Task #68)
  // ============================================================================
  {
    name: "start_goal_update_mode",
    description: "Enter guided GOAL UPDATE MODE — a multi-turn conversational loop that walks the user through each of their goals so they can post a status update for each one. Call this whenever the user says anything like 'let's update my goals', 'update my goals', 'review my goals', 'I want to give goal updates', 'walk me through my goals'. Returns the first goal in the queue along with how many goals are in the queue. After calling this, prompt the user for their update for the FIRST goal (the one returned in `currentGoal`). When they answer, call `record_goal_update`, then call `get_next_goal_to_update` to advance. Stop when `done: true` is returned, or when the user says pause/stop.",
    parameters: {
      type: "object",
      properties: {
        source: { type: "string", enum: ["on_demand", "proactive"], description: "Who initiated this mode: 'on_demand' if the user explicitly asked, 'proactive' if the assistant offered it." },
        onlyStale: { type: "boolean", description: "When true, only include goals that haven't been updated in 7+ days. Defaults to false (walk all active eligible goals)." },
      },
      required: ["source"],
    },
    execute: async (params: any, context: { userId: string; companyId: string }) => {
      if (!context.userId) throw new Error("User authentication required");
      const source: 'on_demand' | 'proactive' = params.source === 'proactive' ? 'proactive' : 'on_demand';
      const onlyStale = !!params.onlyStale;

      // If a session is already open, resume it instead of overwriting progress.
      const existing = await (storage as any).getOpenAssistantSession(context.userId);
      if (existing && existing.mode === 'update_goals') {
        const queue: string[] = (existing.queue as any) || [];
        const cursor = existing.cursor || 0;
        if (cursor < queue.length) {
          const goal = await storage.getGoal(queue[cursor]);
          if (goal && !goal.archived) {
            const lastUpdate = await storage.getLatestGoalUpdate(goal.id);
            return {
              success: true,
              resumed: true,
              totalGoals: queue.length,
              position: cursor + 1,
              completedSoFar: ((existing.completedGoalIds as any) || []).length,
              skippedSoFar: ((existing.skippedGoalIds as any) || []).length,
              currentGoal: {
                id: goal.id,
                title: goal.title,
                status: goal.status,
                priority: goal.priority,
                progress: goal.progress,
                dueDate: goal.dueDate,
                lastUpdateText: lastUpdate?.content || null,
                lastUpdateAt: lastUpdate?.createdAt || goal.updatedAt || null,
              },
              instructions: "Resuming the existing goal update session. Greet the user briefly ('Picking up where we left off — N of M…') and prompt for their update on this goal.",
            };
          }
        }
        // Cursor past end or current goal gone — fall through to create fresh queue.
        await (storage as any).closeAssistantSession(context.userId);
      }

      // Build eligible goal list: all editable active goals (owner OR team member OR RACI assignee).
      const editable: any[] = await (storage as any).getEditableActiveGoalsForUser(context.userId, context.companyId);
      const withMeta = editable.map((g: any) => ({
        goal: g,
        lastUpdateAt: g.lastUpdateAt || null,
      }));

      const staleDate = new Date();
      staleDate.setDate(staleDate.getDate() - 7);

      const filtered = onlyStale
        ? withMeta.filter(x => !x.lastUpdateAt || new Date(x.lastUpdateAt).getTime() < staleDate.getTime())
        : withMeta;

      // Sort: company > team > personal, then oldest update first
      const priorityRank: Record<string, number> = { company: 0, team: 1, personal: 2 };
      filtered.sort((a, b) => {
        const pa = priorityRank[a.goal.priority as string] ?? 2;
        const pb = priorityRank[b.goal.priority as string] ?? 2;
        if (pa !== pb) return pa - pb;
        const ta = a.lastUpdateAt ? new Date(a.lastUpdateAt).getTime() : 0;
        const tb = b.lastUpdateAt ? new Date(b.lastUpdateAt).getTime() : 0;
        return ta - tb;
      });

      if (filtered.length === 0) {
        await (storage as any).closeAssistantSession(context.userId);
        return {
          success: true,
          empty: true,
          message: onlyStale
            ? "You have no stale goals right now — everything has been updated recently. Nice work!"
            : "You have no active goals to update right now.",
        };
      }

      const queue = filtered.map(x => x.goal.id);
      const expiresAt = new Date(Date.now() + 24 * 60 * 60 * 1000);
      await (storage as any).upsertAssistantSession(context.userId, {
        mode: 'update_goals',
        source,
        queue,
        cursor: 0,
        completedGoalIds: [],
        skippedGoalIds: [],
        expiresAt,
      });

      const first = filtered[0];
      const lastUpdate = await storage.getLatestGoalUpdate(first.goal.id);
      const firstStrategies = await db.select().from(goalStrategies)
        .where(eq(goalStrategies.goalId, first.goal.id))
        .orderBy(goalStrategies.position, goalStrategies.createdAt);
      const firstMilestones = await db.select().from(goalMilestones)
        .where(eq(goalMilestones.goalId, first.goal.id))
        .orderBy(goalMilestones.dueDate, goalMilestones.createdAt);
      return {
        success: true,
        totalGoals: queue.length,
        position: 1,
        currentGoal: {
          id: first.goal.id,
          title: first.goal.title,
          status: first.goal.status,
          priority: first.goal.priority,
          progress: first.goal.progress,
          dueDate: first.goal.dueDate,
          outcome: first.goal.outcome ?? null,
          strategies: firstStrategies.map((s: any) => ({ id: s.id, text: s.text, completed: s.completed })),
          milestones: firstMilestones.map((m: any) => ({
            id: m.id,
            title: m.title,
            dueDate: m.dueDate ? new Date(m.dueDate).toISOString() : null,
            completed: !!m.completed,
            assigneeId: m.assigneeId ?? null,
          })),
          lastUpdateText: lastUpdate?.content || null,
          lastUpdateAt: lastUpdate?.createdAt || first.goal.updatedAt || null,
        },
        instructions: "Read the user the goal title, status, and when it was last updated, then ask them for the update. When they respond, call record_goal_update with their answer (action='save'), or action='skip' if they want to skip. If they want to rename the goal, revise its description, revise the outcome statement, add/remove a strategy, or add/complete/reschedule a milestone, confirm the EXACT wording verbatim (or quote which strategy/milestone) and pass newTitle / newDescription / newOutcome / addStrategies / removeStrategyIds / addMilestones / completeMilestoneIds / updateMilestoneDueDates in the same record_goal_update call.",
      };
    },
  },

  {
    name: "get_next_goal_to_update",
    description: "Advance to the next goal in the active Goal Update Mode queue. Returns { done: true, summary } when all goals are processed. Inaccessible/deleted goals are auto-skipped silently. Call this after each record_goal_update.",
    parameters: { type: "object", properties: {} },
    execute: async (_params: any, context: { userId: string; companyId: string }) => {
      const session = await (storage as any).getOpenAssistantSession(context.userId);
      if (!session || session.mode !== 'update_goals') {
        return { success: false, error: "Not in goal update mode. Call start_goal_update_mode first." };
      }
      const queue: string[] = (session.queue as any) || [];
      let pos = (session.cursor || 0) + 1;

      // Pre-fetch current editable set for filtering (defends against goals deleted/moved mid-session)
      const editable: any[] = await (storage as any).getEditableActiveGoalsForUser(context.userId, context.companyId);
      const editableIds = new Set(editable.map((g: any) => g.id));

      let nextGoal: any = null;
      while (pos < queue.length) {
        if (!editableIds.has(queue[pos])) { pos++; continue; }
        const candidate = await storage.getGoal(queue[pos]);
        if (candidate && !candidate.archived) {
          nextGoal = candidate;
          break;
        }
        pos++;
      }

      if (!nextGoal) {
        const completed = ((session.completedGoalIds as any) || []).length;
        const skipped = ((session.skippedGoalIds as any) || []).length;
        await (storage as any).closeAssistantSession(context.userId);
        return {
          success: true,
          done: true,
          summary: `Updated ${completed} of ${queue.length} goals; skipped ${skipped}.`,
          completedCount: completed,
          skippedCount: skipped,
          totalCount: queue.length,
        };
      }

      await (storage as any).updateAssistantSession(context.userId, { cursor: pos });

      const lastUpdate = await storage.getLatestGoalUpdate(nextGoal.id);
      const nextStrategies = await db.select().from(goalStrategies)
        .where(eq(goalStrategies.goalId, nextGoal.id))
        .orderBy(goalStrategies.position, goalStrategies.createdAt);
      const nextMilestones = await db.select().from(goalMilestones)
        .where(eq(goalMilestones.goalId, nextGoal.id))
        .orderBy(goalMilestones.dueDate, goalMilestones.createdAt);
      return {
        success: true,
        done: false,
        position: pos + 1,
        totalGoals: queue.length,
        currentGoal: {
          id: nextGoal.id,
          title: nextGoal.title,
          status: nextGoal.status,
          priority: nextGoal.priority,
          progress: nextGoal.progress,
          dueDate: nextGoal.dueDate,
          outcome: nextGoal.outcome ?? null,
          strategies: nextStrategies.map((s: any) => ({ id: s.id, text: s.text, completed: s.completed })),
          milestones: nextMilestones.map((m: any) => ({
            id: m.id,
            title: m.title,
            dueDate: m.dueDate ? new Date(m.dueDate).toISOString() : null,
            completed: !!m.completed,
            assigneeId: m.assigneeId ?? null,
          })),
          lastUpdateText: lastUpdate?.content || null,
          lastUpdateAt: lastUpdate?.createdAt || nextGoal.updatedAt || null,
        },
      };
    },
  },

  {
    name: "record_goal_update",
    description: "Record the user's update for the current goal in Goal Update Mode. Use action='save' with updateText (the user's status note) and optionally newStatus ('on_track'|'off_track'), newProgress (0-100), newDueDate (ISO date or YYYY-MM-DD), newOutcome (revised outcome statement), newTitle (renamed goal), newDescription (revised long-form description), addStrategies (new strategy texts to append), removeStrategyIds (existing strategy IDs to delete), addMilestones (new milestones to create), completeMilestoneIds (milestone IDs to mark done), and/or updateMilestoneDueDates (milestone IDs with new due dates) when they mention them. Use action='skip' to skip this goal with no update. After calling this, call get_next_goal_to_update to advance. IMPORTANT: When the user mentions a number/percentage (e.g. 'we're at 60%'), a status word ('on track', 'off track', 'slipping', 'behind'), or a new deadline ('push it to next Friday', 'move due date to June 30'), ASK them to confirm and pass the value as newStatus/newProgress/newDueDate — do not just put it in updateText. CRITICAL FOR TITLE/DESCRIPTION/OUTCOME/STRATEGIES/MILESTONES: Always read back the EXACT wording (and resolved dates for milestones) you're about to save and get a verbal 'yes' before calling — never rephrase the user's words. For removeStrategyIds, completeMilestoneIds, and updateMilestoneDueDates, look up the current strategies/milestones (start_goal_update_mode and get_next_goal_to_update return them) and confirm WHICH one by quoting its text.",
    parameters: {
      type: "object",
      properties: {
        goalId: { type: "string", description: "The goal ID being updated (must be the current goal from start/get_next)." },
        action: { type: "string", enum: ["save", "skip"] },
        updateText: { type: "string", description: "The user's update text. Required when action='save' UNLESS the only change is to outcome/strategies/milestones." },
        newStatus: { type: "string", enum: ["on_track", "off_track"], description: "Optional new status if the user changed it." },
        newProgress: { type: "number", minimum: 0, maximum: 100, description: "Optional new progress percentage." },
        newDueDate: { type: "string", description: "Optional new due date in ISO 8601 format (e.g. '2026-06-30' or full ISO timestamp). Pass null or omit to leave the due date unchanged. Pass an empty string to clear the due date." },
        newOutcome: { type: "string", description: "Optional revised outcome statement. Pass the FULL new wording, confirmed verbatim with the user. Pass an empty string to clear the outcome." },
        newTitle: { type: "string", description: "Optional renamed goal title. Pass the FULL new title, confirmed verbatim with the user. Must be a non-empty string — titles cannot be cleared." },
        newDescription: { type: "string", description: "Optional revised long-form description. Pass the FULL new wording, confirmed verbatim with the user. Pass an empty string to clear the description." },
        addStrategies: { type: "array", items: { type: "string" }, description: "Optional list of new strategy texts to add to the goal. Each becomes its own completable strategy item, appended to the end of the existing list." },
        removeStrategyIds: { type: "array", items: { type: "string" }, description: "Optional list of strategy IDs to delete. Get IDs from start_goal_update_mode/get_next_goal_to_update which return the goal's current strategies." },
        addMilestones: {
          type: "array",
          description: "Optional list of new milestones to create on this goal. Each becomes a checkpoint with an optional due date and assignee. Assigning a milestone auto-creates a linked todo.",
          items: {
            type: "object",
            properties: {
              title: { type: "string", description: "Milestone title — confirmed verbatim with the user." },
              dueDate: { type: "string", description: "Optional due date in ISO format (YYYY-MM-DD or full ISO timestamp). Resolve relative phrases like 'next Friday' against today's date before passing." },
              assigneeId: { type: "string", description: "Optional user ID to assign the milestone to (defaults to the current user). Use list_company_users to look up IDs." },
            },
            required: ["title"],
          },
        },
        completeMilestoneIds: { type: "array", items: { type: "string" }, description: "Optional list of milestone IDs to mark as completed. Get IDs from the milestones array in start_goal_update_mode / get_next_goal_to_update. Quote the milestone text back before saving." },
        updateMilestoneDueDates: {
          type: "array",
          description: "Optional list of milestone due-date changes. Each entry takes an existing milestoneId and a new dueDate (ISO format, or empty string to clear).",
          items: {
            type: "object",
            properties: {
              milestoneId: { type: "string", description: "Existing milestone ID from the currentGoal.milestones payload." },
              dueDate: { type: "string", description: "New due date in ISO format (YYYY-MM-DD or full ISO timestamp). Pass an empty string to clear the due date." },
            },
            required: ["milestoneId", "dueDate"],
          },
        },
      },
      required: ["goalId", "action"],
    },
    execute: async (params: any, context: { userId: string; companyId: string }) => {
      if (!context.userId) throw new Error("User authentication required");
      const session = await (storage as any).getOpenAssistantSession(context.userId);
      if (!session || session.mode !== 'update_goals') {
        return { success: false, error: "Not in goal update mode." };
      }

      const completed: string[] = ((session.completedGoalIds as any) || []).slice();
      const skipped: string[] = ((session.skippedGoalIds as any) || []).slice();

      if (params.action === 'skip') {
        if (!skipped.includes(params.goalId)) skipped.push(params.goalId);
        await (storage as any).updateAssistantSession(context.userId, { skippedGoalIds: skipped });
        return { success: true, skipped: true, goalId: params.goalId };
      }

      // action === 'save'
      const goalWithDetails = await storage.getGoalWithDetails(params.goalId, context.companyId);
      if (!goalWithDetails) {
        return { success: false, error: "Goal not found or no longer accessible." };
      }
      const goal = goalWithDetails.goal || goalWithDetails;
      const goalTeamsList = goalWithDetails.teams || [];
      const userTeams = await storage.getUserTeams(context.userId, context.companyId);
      const userTeamIds = new Set(userTeams.map((t: any) => t.id));
      const isOwner = goal.assigneeId === context.userId;
      const isRaci = await storage.isGoalRaciAssignee(context.userId, params.goalId);
      const hasTeamAccess = goalTeamsList.some((t: any) => userTeamIds.has(t.id));
      if (!isOwner && !hasTeamAccess && !isRaci) {
        return { success: false, error: "Access denied: not allowed to update this goal." };
      }

      const trimmed = (params.updateText || '').trim();
      const hasOutcomeChange = typeof params.newOutcome === 'string';
      const hasTitleChange = typeof params.newTitle === 'string';
      const hasDescriptionChange = typeof params.newDescription === 'string';
      const addStrategies: string[] = Array.isArray(params.addStrategies)
        ? params.addStrategies.map((s: any) => (typeof s === 'string' ? s.trim() : '')).filter((s: string) => s.length > 0)
        : [];
      const removeStrategyIds: string[] = Array.isArray(params.removeStrategyIds)
        ? params.removeStrategyIds.filter((s: any) => typeof s === 'string' && s.length > 0)
        : [];
      const hasStrategyChange = addStrategies.length > 0 || removeStrategyIds.length > 0;

      const addMilestonesRaw: any[] = Array.isArray(params.addMilestones) ? params.addMilestones : [];
      const addMilestonesInput = addMilestonesRaw
        .map((m: any) => ({
          title: typeof m?.title === 'string' ? m.title.trim() : '',
          dueDate: typeof m?.dueDate === 'string' ? m.dueDate.trim() : '',
          assigneeId: typeof m?.assigneeId === 'string' ? m.assigneeId.trim() : '',
        }))
        .filter((m: any) => m.title.length > 0);
      const completeMilestoneIds: string[] = Array.isArray(params.completeMilestoneIds)
        ? params.completeMilestoneIds.filter((s: any) => typeof s === 'string' && s.length > 0)
        : [];
      const updateMilestoneDueDatesRaw: any[] = Array.isArray(params.updateMilestoneDueDates) ? params.updateMilestoneDueDates : [];
      const updateMilestoneDueDatesInput = updateMilestoneDueDatesRaw
        .map((u: any) => ({
          milestoneId: typeof u?.milestoneId === 'string' ? u.milestoneId.trim() : '',
          dueDate: typeof u?.dueDate === 'string' ? u.dueDate : '',
        }))
        .filter((u: any) => u.milestoneId.length > 0);
      const hasMilestoneChange =
        addMilestonesInput.length > 0 ||
        completeMilestoneIds.length > 0 ||
        updateMilestoneDueDatesInput.length > 0;

      if (!trimmed && !hasOutcomeChange && !hasTitleChange && !hasDescriptionChange && !hasStrategyChange && !hasMilestoneChange) {
        return { success: false, error: "updateText is required when action='save' (unless changing newTitle, newDescription, newOutcome, strategies, or milestones)." };
      }

      if (hasTitleChange && params.newTitle.trim() === '') {
        return { success: false, error: "newTitle cannot be empty — goal titles are required." };
      }

      let update: any = null;
      if (trimmed) {
        update = await storage.createGoalUpdate({
          goalId: params.goalId,
          content: trimmed,
          createdById: context.userId,
        });
      }

      const goalPatch: any = {};
      const prevStatus = goal.status;
      const prevProgress = goal.progress;
      const prevDueDate = goal.dueDate ? new Date(goal.dueDate).toISOString() : null;
      const prevOutcome = goal.outcome ?? null;
      const prevTitle = goal.title ?? '';
      const prevDescription = goal.description ?? null;

      if (params.newStatus && params.newStatus !== prevStatus) {
        goalPatch.status = params.newStatus;
      }
      if (typeof params.newProgress === 'number') {
        const rounded = Math.round(params.newProgress);
        if (rounded !== prevProgress) goalPatch.progress = rounded;
      }

      let dueDateChanged = false;
      let newDueDateIso: string | null = null;
      if (typeof params.newDueDate === 'string') {
        if (params.newDueDate.trim() === '') {
          if (prevDueDate !== null) {
            goalPatch.dueDate = null;
            dueDateChanged = true;
          }
        } else {
          const parsed = new Date(params.newDueDate);
          if (isNaN(parsed.getTime())) {
            return { success: false, error: `Could not parse newDueDate "${params.newDueDate}". Use ISO format like 2026-06-30.` };
          }
          newDueDateIso = parsed.toISOString();
          if (newDueDateIso !== prevDueDate) {
            goalPatch.dueDate = parsed;
            dueDateChanged = true;
          }
        }
      }

      let outcomeChanged = false;
      let newOutcomeValue: string | null = null;
      if (hasOutcomeChange) {
        const trimmedOutcome = params.newOutcome.trim();
        newOutcomeValue = trimmedOutcome === '' ? null : trimmedOutcome;
        if (newOutcomeValue !== prevOutcome) {
          goalPatch.outcome = newOutcomeValue;
          outcomeChanged = true;
        }
      }

      let titleChanged = false;
      let newTitleValue: string = prevTitle;
      if (hasTitleChange) {
        const trimmedTitle = params.newTitle.trim();
        if (trimmedTitle !== prevTitle) {
          goalPatch.title = trimmedTitle;
          newTitleValue = trimmedTitle;
          titleChanged = true;
        }
      }

      let descriptionChanged = false;
      let newDescriptionValue: string | null = prevDescription;
      if (hasDescriptionChange) {
        const trimmedDescription = params.newDescription.trim();
        newDescriptionValue = trimmedDescription === '' ? null : trimmedDescription;
        if (newDescriptionValue !== prevDescription) {
          goalPatch.description = newDescriptionValue;
          descriptionChanged = true;
        }
      }

      if (Object.keys(goalPatch).length > 0) {
        await storage.updateGoal(params.goalId, goalPatch);

        try {
          if (goalPatch.status) {
            await storage.createGoalActivity({
              goalId: params.goalId,
              userId: context.userId,
              action: 'status_changed',
              changes: JSON.stringify({ from: prevStatus, to: goalPatch.status }),
            });
          }
          if (typeof goalPatch.progress === 'number') {
            await storage.createGoalActivity({
              goalId: params.goalId,
              userId: context.userId,
              action: 'progress_changed',
              changes: JSON.stringify({ from: prevProgress, to: goalPatch.progress }),
            });
          }
          if (dueDateChanged) {
            await storage.createGoalActivity({
              goalId: params.goalId,
              userId: context.userId,
              action: 'due_date_changed',
              changes: JSON.stringify({ from: prevDueDate, to: goalPatch.dueDate ? (goalPatch.dueDate as Date).toISOString() : null }),
            });
          }
          if (outcomeChanged) {
            await storage.createGoalActivity({
              goalId: params.goalId,
              userId: context.userId,
              action: 'outcome_changed',
              changes: JSON.stringify({ from: prevOutcome, to: newOutcomeValue }),
            });
          }
          if (titleChanged) {
            await storage.createGoalActivity({
              goalId: params.goalId,
              userId: context.userId,
              action: 'title_changed',
              changes: JSON.stringify({ from: prevTitle, to: newTitleValue }),
            });
          }
          if (descriptionChanged) {
            await storage.createGoalActivity({
              goalId: params.goalId,
              userId: context.userId,
              action: 'description_changed',
              changes: JSON.stringify({ from: prevDescription, to: newDescriptionValue }),
            });
          }
        } catch (activityError) {
          console.error('Failed to create goal activity from record_goal_update:', activityError);
        }
      }

      // Apply strategy add/remove operations
      const addedStrategies: { id: string; text: string }[] = [];
      const removedStrategies: { id: string; text: string }[] = [];
      if (hasStrategyChange) {
        try {
          const existing = await db.select().from(goalStrategies).where(eq(goalStrategies.goalId, params.goalId));
          const existingById = new Map(existing.map((s: any) => [s.id, s]));

          // Removes first
          for (const sid of removeStrategyIds) {
            const target = existingById.get(sid);
            if (!target) continue;
            await db.delete(goalStrategies).where(and(eq(goalStrategies.id, sid), eq(goalStrategies.goalId, params.goalId)));
            removedStrategies.push({ id: (target as any).id, text: (target as any).text });
          }

          // Adds appended to end
          let nextPos = existing.length;
          for (const text of addStrategies) {
            const [row] = await db.insert(goalStrategies)
              .values({ goalId: params.goalId, text, position: nextPos })
              .returning();
            nextPos++;
            if (row) addedStrategies.push({ id: row.id, text: row.text });
          }

          if (addedStrategies.length > 0 || removedStrategies.length > 0) {
            try {
              await storage.createGoalActivity({
                goalId: params.goalId,
                userId: context.userId,
                action: 'strategies_changed',
                changes: JSON.stringify({
                  added: addedStrategies.map(s => s.text),
                  removed: removedStrategies.map(s => s.text),
                }),
              });
            } catch (activityError) {
              console.error('Failed to create strategies_changed activity:', activityError);
            }
          }
        } catch (strategyError) {
          console.error('Failed to apply strategy changes from record_goal_update:', strategyError);
        }
      }

      // Apply milestone add / complete / due-date operations
      const addedMilestones: { id: string; title: string; dueDate: string | null; assigneeId: string | null; linkedTodoId: string | null }[] = [];
      const completedMilestones: { id: string; title: string }[] = [];
      const updatedMilestoneDueDates: { id: string; title: string; from: string | null; to: string | null }[] = [];
      const milestoneTeamIds: string[] = (goalTeamsList || []).map((t: any) => t.id).filter((id: any) => typeof id === 'string');
      const primaryMilestoneTeamId: string | undefined = milestoneTeamIds[0];

      if (hasMilestoneChange) {
        const userTimezone = (context as any).userTimezone || 'UTC';

        // Parse incoming due dates up-front so we fail loudly before touching the DB
        const parsedAddMilestones: { title: string; dueDate: Date | null; assigneeId: string | null }[] = [];
        for (const m of addMilestonesInput) {
          let dueDate: Date | null = null;
          if (m.dueDate) {
            dueDate = parseDateWithTimezone(m.dueDate, userTimezone);
            if (!dueDate || isNaN(dueDate.getTime())) {
              return { success: false, error: `Could not parse due date "${m.dueDate}" for new milestone "${m.title}". Use ISO format like 2026-06-30.` };
            }
          }
          let assigneeId: string | null = null;
          if (m.assigneeId) {
            try {
              assigneeId = await validateAssigneeId(m.assigneeId, context.userId, context.companyId, storage);
            } catch (e: any) {
              return { success: false, error: `Invalid assignee for milestone "${m.title}": ${e?.message || 'not found'}` };
            }
          }
          parsedAddMilestones.push({ title: m.title, dueDate, assigneeId });
        }

        const parsedDueDateUpdates: { milestoneId: string; dueDate: Date | null; clear: boolean }[] = [];
        for (const u of updateMilestoneDueDatesInput) {
          if (u.dueDate.trim() === '') {
            parsedDueDateUpdates.push({ milestoneId: u.milestoneId, dueDate: null, clear: true });
          } else {
            const parsed = parseDateWithTimezone(u.dueDate, userTimezone);
            if (!parsed || isNaN(parsed.getTime())) {
              return { success: false, error: `Could not parse due date "${u.dueDate}" for milestone ${u.milestoneId}. Use ISO format like 2026-06-30.` };
            }
            parsedDueDateUpdates.push({ milestoneId: u.milestoneId, dueDate: parsed, clear: false });
          }
        }

        try {
          const milestoneTodoPriority = goal.priority === 'company' ? '1' : goal.priority === 'team' ? '2' : '3';

          await db.transaction(async (tx) => {
            // Pre-fetch existing milestones for this goal (lock for safety on the ones we touch)
            const targetIds = new Set<string>([
              ...completeMilestoneIds,
              ...parsedDueDateUpdates.map(u => u.milestoneId),
            ]);

            const existingMilestonesById = new Map<string, any>();
            if (targetIds.size > 0) {
              const rows = await tx
                .select()
                .from(goalMilestones)
                .where(and(eq(goalMilestones.goalId, params.goalId), inArray(goalMilestones.id, Array.from(targetIds))))
                .for('update');
              for (const row of rows as any[]) existingMilestonesById.set(row.id, row);
            }

            // 1. Adds (with optional linked todo for assignees)
            for (const m of parsedAddMilestones) {
              const [createdMilestone] = await tx
                .insert(goalMilestones)
                .values({
                  goalId: params.goalId,
                  title: m.title,
                  dueDate: m.dueDate,
                  assigneeId: m.assigneeId,
                  completed: false,
                })
                .returning();

              let finalMilestone: any = createdMilestone;
              if (m.assigneeId && primaryMilestoneTeamId) {
                const [linkedTodo] = await tx
                  .insert(todos)
                  .values({
                    title: `[Milestone] ${m.title}`,
                    description: `Milestone from goal: ${goal.title || 'Unknown Goal'}`,
                    assigneeId: m.assigneeId,
                    createdBy: context.userId,
                    teamId: primaryMilestoneTeamId,
                    goalId: goal.id,
                    dueDate: m.dueDate,
                    priority: milestoneTodoPriority,
                    status: 'not_started',
                  })
                  .returning();
                if (goal.id) {
                  await tx.insert(goalTodos).values({ goalId: goal.id, todoId: linkedTodo.id });
                }
                const [updatedMilestone] = await tx
                  .update(goalMilestones)
                  .set({ linkedTodoId: linkedTodo.id })
                  .where(eq(goalMilestones.id, createdMilestone.id))
                  .returning();
                finalMilestone = updatedMilestone;
              }

              addedMilestones.push({
                id: finalMilestone.id,
                title: finalMilestone.title,
                dueDate: finalMilestone.dueDate ? new Date(finalMilestone.dueDate).toISOString() : null,
                assigneeId: finalMilestone.assigneeId ?? null,
                linkedTodoId: finalMilestone.linkedTodoId ?? null,
              });
            }

            // 2. Completes
            for (const mid of completeMilestoneIds) {
              const existing = existingMilestonesById.get(mid);
              if (!existing) continue; // silently skip unknown/not-in-this-goal
              if (existing.completed) {
                completedMilestones.push({ id: existing.id, title: existing.title });
                continue;
              }
              const now = new Date();
              await tx
                .update(goalMilestones)
                .set({ completed: true, completedAt: now, updatedAt: now })
                .where(eq(goalMilestones.id, mid));
              if (existing.linkedTodoId) {
                const todoUpdates: any = { status: 'completed', completedAt: now };
                await tx
                  .update(todos)
                  .set(todoUpdates)
                  .where(eq(todos.id, existing.linkedTodoId));
              }
              completedMilestones.push({ id: existing.id, title: existing.title });
            }

            // 3. Due-date updates
            for (const u of parsedDueDateUpdates) {
              const existing = existingMilestonesById.get(u.milestoneId);
              if (!existing) continue;
              const prevIso = existing.dueDate ? new Date(existing.dueDate).toISOString() : null;
              const nextIso = u.dueDate ? u.dueDate.toISOString() : null;
              if (prevIso === nextIso) {
                updatedMilestoneDueDates.push({ id: existing.id, title: existing.title, from: prevIso, to: nextIso });
                continue;
              }
              await tx
                .update(goalMilestones)
                .set({ dueDate: u.dueDate, updatedAt: new Date() })
                .where(eq(goalMilestones.id, existing.id));
              if (existing.linkedTodoId) {
                await tx
                  .update(todos)
                  .set({ dueDate: u.dueDate })
                  .where(eq(todos.id, existing.linkedTodoId));
              }
              updatedMilestoneDueDates.push({ id: existing.id, title: existing.title, from: prevIso, to: nextIso });
            }
          });

          // Goal-level activity entries (one per logical change, mirroring routes.ts naming)
          try {
            for (const m of addedMilestones) {
              await storage.createGoalActivity({
                goalId: params.goalId,
                userId: context.userId,
                action: 'milestone_added',
                changes: JSON.stringify({ milestoneId: m.id, title: m.title }),
              });
            }
            for (const m of completedMilestones) {
              await storage.createGoalActivity({
                goalId: params.goalId,
                userId: context.userId,
                action: 'milestone_completed',
                changes: JSON.stringify({ milestoneId: m.id, title: m.title }),
              });
            }
            for (const u of updatedMilestoneDueDates) {
              await storage.createGoalActivity({
                goalId: params.goalId,
                userId: context.userId,
                action: 'milestone_updated',
                changes: JSON.stringify({ milestoneId: u.id, title: u.title, dueDateFrom: u.from, dueDateTo: u.to }),
              });
            }
          } catch (activityError) {
            console.error('Failed to create milestone activity entries from record_goal_update:', activityError);
          }
        } catch (milestoneError) {
          console.error('Failed to apply milestone changes from record_goal_update:', milestoneError);
        }
      }

      const milestoneAssigneeIds = new Set<string>();
      for (const m of addedMilestones) {
        if (m.assigneeId) milestoneAssigneeIds.add(m.assigneeId);
      }
      const milestoneCacheKeys = hasMilestoneChange
        ? [
            `/api/goals/${params.goalId}/milestones`,
            ...Array.from(milestoneAssigneeIds).map(uid => `/api/users/${uid}/milestones`),
            `/api/users/${context.userId}/milestones`,
            ...milestoneTeamIds.map(tid => `/api/teams/${tid}/todos`),
            ...milestoneTeamIds.map(tid => `/api/teams/${tid}/goals`),
            `/api/dashboard/stats`,
          ]
        : [];

      webSocketBroadcaster.broadcastCacheInvalidation(context.companyId, [
        `/api/goals/${params.goalId}/updates`,
        `/api/goals/${params.goalId}/updates/latest`,
        `/api/goals/${params.goalId}`,
        `/api/goals/${params.goalId}/activity`,
        `/api/goals/${params.goalId}/activities`,
        `/api/goals/${params.goalId}/strategies`,
        `/api/goals/${params.goalId}/details`,
        `/api/users/${context.userId}/goals`,
        `/api/goals`,
        ...milestoneCacheKeys,
      ], { userId: context.userId, action: 'update', entityType: 'goal', entityId: params.goalId });

      if (!completed.includes(params.goalId)) completed.push(params.goalId);
      await (storage as any).updateAssistantSession(context.userId, { completedGoalIds: completed });

      return {
        success: true,
        saved: true,
        goalId: params.goalId,
        goalTitle: goal.title,
        updateId: update?.id ?? null,
        statusChanged: !!goalPatch.status,
        progressChanged: typeof goalPatch.progress === 'number',
        dueDateChanged,
        outcomeChanged,
        titleChanged,
        descriptionChanged,
        strategiesChanged: addedStrategies.length > 0 || removedStrategies.length > 0,
        newStatus: goalPatch.status ?? null,
        newProgress: typeof goalPatch.progress === 'number' ? goalPatch.progress : null,
        newDueDate: dueDateChanged ? (goalPatch.dueDate ? (goalPatch.dueDate as Date).toISOString() : null) : null,
        newOutcome: outcomeChanged ? newOutcomeValue : null,
        newTitle: titleChanged ? newTitleValue : null,
        newDescription: descriptionChanged ? newDescriptionValue : null,
        addedStrategies,
        removedStrategies,
        milestonesChanged: hasMilestoneChange,
        addedMilestones,
        completedMilestones,
        updatedMilestoneDueDates,
      };
    },
  },

  {
    name: "pause_goal_update_mode",
    description: "Pause the active Goal Update Mode but keep the session for 24h so the user can resume where they left off. Use when the user says 'pause', 'stop for now', 'let's pick this up later'.",
    parameters: { type: "object", properties: {} },
    execute: async (_params: any, context: { userId: string }) => {
      const session = await (storage as any).getOpenAssistantSession(context.userId);
      if (!session) return { success: true, paused: false, message: "No active session to pause." };
      // Refresh expiration to 24h from now; keep row intact for resume
      await (storage as any).updateAssistantSession(context.userId, { expiresAt: new Date(Date.now() + 24 * 60 * 60 * 1000) });
      const queue: string[] = (session.queue as any) || [];
      const remaining = Math.max(0, queue.length - session.cursor);
      return { success: true, paused: true, remainingGoals: remaining, totalGoals: queue.length };
    },
  },

  {
    name: "end_goal_update_mode",
    description: "End the active Goal Update Mode and discard the session. Use when the user says 'done', 'that's all', 'exit update mode', 'stop'.",
    parameters: { type: "object", properties: {} },
    execute: async (_params: any, context: { userId: string }) => {
      const session = await (storage as any).getOpenAssistantSession(context.userId);
      if (!session) return { success: true, ended: false };
      const completed = ((session.completedGoalIds as any) || []).length;
      const skipped = ((session.skippedGoalIds as any) || []).length;
      const total = ((session.queue as any) || []).length;
      await (storage as any).closeAssistantSession(context.userId);
      return { success: true, ended: true, completedCount: completed, skippedCount: skipped, totalCount: total };
    },
  },

  {
    name: "get_stale_goals_for_user",
    description: "Get the list of the user's goals that haven't been updated in 7+ days. Read-only helper used to decide whether to proactively offer goal-update mode. Returns count and a short list of titles.",
    parameters: { type: "object", properties: {} },
    execute: async (_params: any, context: { userId: string; companyId: string }) => {
      const stale = await (storage as any).getStaleGoalsForUser(context.userId, context.companyId);
      return {
        success: true,
        count: stale.length,
        goals: stale.slice(0, 10).map((g: any) => ({
          id: g.id,
          title: g.title,
          status: g.status,
          priority: g.priority,
          lastUpdateAt: g.lastUpdateAt || g.updatedAt,
        })),
      };
    },
  },
];

// Helper function to evaluate if a metric meets its goal
function evaluateMetricGoal(currentValue: string, goalValue: string, orientationRule: string | null): boolean | null {
  try {
    const current = parseFloat(currentValue.replace(/[^0-9.-]/g, ''));
    const goal = parseFloat(goalValue.replace(/[^0-9.-]/g, ''));
    
    if (isNaN(current) || isNaN(goal)) return null;
    
    switch (orientationRule) {
      case 'greater_than_or_equal':
        return current >= goal;
      case 'less_than_or_equal':
        return current <= goal;
      case 'equal_to':
        return current === goal;
      default:
        return current >= goal; // Default to greater than or equal
    }
  } catch {
    return null;
  }
}

// Helper function to get tool definitions for OpenAI Chat Completions API
export function getToolDefinitions() {
  return aiToolFunctions.map(tool => ({
    type: "function" as const,
    function: {
      name: tool.name,
      description: tool.description,
      parameters: tool.parameters
    }
  }));
}

// Helper function to get tool definitions for OpenAI Realtime API (flatter format)
export function getRealtimeToolDefinitions() {
  return aiToolFunctions.map(tool => ({
    type: "function" as const,
    name: tool.name,
    description: tool.description,
    parameters: tool.parameters
  }));
}

// Helper function to execute a tool
export async function executeTool(
  toolName: string,
  params: any,
  context: { userId: string; companyId: string; userTimezone?: string }
) {
  const tool = aiToolFunctions.find(t => t.name === toolName);
  if (!tool) {
    throw new Error(`Tool ${toolName} not found`);
  }
  
  try {
    return await tool.execute(params, context);
  } catch (error) {
    console.error(`Error executing tool ${toolName}:`, error);
    throw error;
  }
}