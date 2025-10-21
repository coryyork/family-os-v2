import { storage } from "./storage";

/**
 * Shared service for fetching Limitless lifelogs
 * Used by both the API routes and the voice AI tools
 */

// Simple in-memory cache to speed up voice AI responses
// Cache expires after 5 minutes
const cache = new Map<string, { data: any; timestamp: number }>();
const CACHE_TTL = 5 * 60 * 1000; // 5 minutes

// Export function to clear cache for testing
export function clearLimitlessCache() {
  cache.clear();
  console.log('🗑️ [Limitless Service] Cache cleared');
}

export interface LimitlessSearchParams {
  search?: string;
  date?: string;
  sort?: 'asc' | 'desc';
  cursor?: string;
}

export interface LimitlessLifelog {
  id: string;
  title: string;
  markdown: string;
  contents?: any[];
  startTime?: string;
  endTime?: string;
  isStarred?: boolean;
}

export interface LimitlessSearchResult {
  success: boolean;
  results: Array<{
    id: string;
    title: string;
    summary: string;
    transcript: string;
    fullContent: string;
    startTime?: string;
    endTime?: string;
    isStarred?: boolean;
    citationText: string;
    viewUrl: string;
  }>;
  count: number;
  message: string;
  citationInstructions?: string;
}

// Helper function to extract full transcript from contents array
function extractTranscript(contents: any[]): string {
  if (!contents || contents.length === 0) return '';
  
  const transcriptParts: string[] = [];
  
  const processContent = (content: any) => {
    if (content.type === 'transcript' && content.content) {
      // Try multiple speaker field options in order of preference
      const speaker = content.speakerName || 
                    content.speakerIdentifier || 
                    content.speaker || 
                    content.name ||
                    'Unknown Speaker';
      
      const timestamp = content.startTime ? new Date(content.startTime).toLocaleTimeString() : '';
      transcriptParts.push(`[${timestamp}] ${speaker}: ${content.content}`);
    }
    
    // Recursively process children if they exist
    if (content.children && Array.isArray(content.children)) {
      content.children.forEach(processContent);
    }
  };
  
  contents.forEach(processContent);
  return transcriptParts.join('\n');
}

/**
 * Search Limitless lifelogs for a user
 * This is the single source of truth for fetching Limitless data
 */
export async function searchLimitlessLifelogs(
  userId: string,
  params: LimitlessSearchParams
): Promise<LimitlessSearchResult> {
  try {
    console.log('🔍 [Limitless Service] Searching with params:', params);
    
    // Check cache first for faster voice AI responses
    const cacheKey = `${userId}:${JSON.stringify(params)}`;
    const cached = cache.get(cacheKey);
    if (cached && Date.now() - cached.timestamp < CACHE_TTL) {
      console.log('⚡ [Limitless Service] Returning cached data');
      return cached.data;
    }
    
    // Get user and verify API key
    const user = await storage.getUser(userId);
    console.log('👤 [Limitless Service] User has API key:', !!user?.limitlessApiKey);
    
    if (!user?.limitlessApiKey) {
      console.log('❌ [Limitless Service] No API key found');
      return {
        success: false,
        results: [],
        count: 0,
        message: "Limitless API key not configured. User needs to connect their Limitless account in settings."
      };
    }

    // Build query parameters
    const searchParams = new URLSearchParams();
    if (params.search) searchParams.append('search', params.search);
    if (params.date) searchParams.append('date', params.date);
    if (params.sort) searchParams.append('sort', params.sort);
    if (params.cursor) searchParams.append('cursor', params.cursor);
    
    // Add timezone
    const timezone = user.timezone || Intl.DateTimeFormat().resolvedOptions().timeZone;
    searchParams.append('timezone', timezone);

    const apiUrl = `https://api.limitless.ai/v1/lifelogs?${searchParams.toString()}`;
    console.log('📡 [Limitless Service] Calling API:', apiUrl);

    const response = await fetch(apiUrl, {
      headers: {
        'X-API-Key': user.limitlessApiKey
      }
    });

    console.log('📥 [Limitless Service] Response status:', response.status);

    if (!response.ok) {
      const errorText = await response.text();
      console.log('❌ [Limitless Service] API error:', response.status, errorText);
      
      if (response.status === 401) {
        return {
          success: false,
          results: [],
          count: 0,
          message: "Invalid Limitless API key. User needs to reconnect their Limitless account."
        };
      }
      if (response.status === 429) {
        return {
          success: false,
          results: [],
          count: 0,
          message: "Limitless API rate limit exceeded. Please try again later."
        };
      }
      
      return {
        success: false,
        results: [],
        count: 0,
        message: `Limitless API error: ${response.statusText}`
      };
    }

    const data = await response.json();
    const lifelogs: LimitlessLifelog[] = data.data?.lifelogs || [];
    console.log('✅ [Limitless Service] Found', lifelogs.length, 'recordings');

    // Format results with full transcript and citation info
    const results = lifelogs.map((lifelog, index) => {
      // The markdown field IS the full transcript - it contains the complete conversation
      // Try to extract from contents array first (structured), fallback to markdown
      const structuredTranscript = extractTranscript(lifelog.contents || []);
      const fullTranscript = structuredTranscript || lifelog.markdown || '';
      
      // Warn if transcript is empty - this means we're not getting conversation data
      if (!fullTranscript || fullTranscript.trim().length === 0) {
        console.warn(`⚠️ [Limitless Service] Recording "${lifelog.title}" (${lifelog.id}) has EMPTY transcript! 
          - contents array: ${lifelog.contents ? lifelog.contents.length + ' items' : 'null/undefined'}
          - markdown field: ${lifelog.markdown ? lifelog.markdown.length + ' chars' : 'empty/undefined'}
          AI will not have conversation details for this recording!`);
      }
      
      // Log the first result to verify we're getting the full conversation
      if (index === 0) {
        console.log('📝 [Limitless Service] First result data:', 
          '\n  Title:', lifelog.title,
          '\n  Markdown length:', (lifelog.markdown || '').length, 'characters',
          '\n  Contents array:', lifelog.contents ? lifelog.contents.length + ' items' : 'none',
          '\n  Final transcript length:', fullTranscript.length, 'characters',
          '\n  Transcript preview:', fullTranscript.substring(0, 300) + '...'
        );
      }
      
      const recordingDate = lifelog.startTime ? new Date(lifelog.startTime).toLocaleDateString() : 'Unknown date';
      const recordingTime = lifelog.startTime ? new Date(lifelog.startTime).toLocaleTimeString() : '';
      
      return {
        id: lifelog.id,
        title: lifelog.title,
        summary: lifelog.markdown || '', // Keep for backward compatibility
        transcript: fullTranscript, // This is the FULL conversation data
        fullContent: fullTranscript,
        startTime: lifelog.startTime,
        endTime: lifelog.endTime,
        isStarred: lifelog.isStarred,
        // Citation info for the AI to use - MUST be included in responses
        citationText: `"${lifelog.title}" from ${recordingDate} at ${recordingTime}`,
        viewUrl: `/limitless?highlight=${lifelog.id}`,
        // Additional citation formats for AI
        shortCitation: `[View recording](/limitless?highlight=${lifelog.id})`,
        fullCitation: `[View recording: ${lifelog.title}](/limitless?highlight=${lifelog.id})`
      };
    });

    const result = {
      success: true,
      results,
      count: results.length,
      message: results.length > 0 
        ? `Found ${results.length} relevant recording(s). Each result contains:
- "transcript" field: FULL conversation word-for-word (USE THIS FIRST if available)
- "summary" field: Overview/summary (only use if transcript is empty)
        
CRITICAL INSTRUCTIONS:
1. ALWAYS use the "transcript" field FIRST - it contains the complete conversation
2. Only use "summary" if the "transcript" field is empty
3. ONLY state information that appears VERBATIM in the transcript or summary
4. NEVER invent, guess, or extrapolate details not explicitly present
5. If asked for specifics not in the data, say: "I found recordings but don't have that detail. [View recording](viewUrl)"
6. ALWAYS include citation links for ANY information you reference`
        : "No relevant recordings found in your Limitless lifelogs.",
      citationInstructions: "When referencing information, cite your source: 'Based on your recording [citationText]' with link: [View recording](viewUrl)"
    };
    
    // Cache the result for faster subsequent requests
    cache.set(cacheKey, { data: result, timestamp: Date.now() });
    
    return result;
  } catch (error) {
    console.error('[Limitless Service] Error:', error);
    return {
      success: false,
      results: [],
      count: 0,
      message: "Failed to search Limitless recordings. Please try again."
    };
  }
}
