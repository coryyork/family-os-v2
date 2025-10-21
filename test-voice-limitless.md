# Voice AI Testing Guide for Limitless Integration

## Test Scenarios

### Test 1: Basic Recording Search
**User says:** "What did I talk about yesterday?"
**Expected response:** 
- AI should call search_limitless_lifelogs tool
- Response should mention specific topics from transcripts
- Must include citation link: [View recording](/limitless?highlight=ID)

### Test 2: Specific Detail Search  
**User says:** "What gift card did someone recommend?"
**Expected response:**
- "Someone recommended a spa gift card. [View recording](/limitless?highlight=ID)"
- NOT: "Discussion with Alana about spa gift cards" (unless "Alana" is in transcript)
- NOT: "product launch strategy" (unless that's in transcript)

### Test 3: Non-existent Detail
**User says:** "What did I say about the budget meeting?"
**Expected response (if not in transcript):**
- "I found recordings but that specific detail isn't mentioned. [View recording](/limitless?highlight=ID)"
- NOT making up details about a budget meeting

## Key Improvements Made

1. **Voice AI Response Cutoff Fix:**
   - Increased `max_response_output_tokens` to 4096 to allow longer responses
   - Adjusted `silence_duration_ms` to 800ms to prevent premature cutoff
   - Set balanced `threshold` of 0.6 to reduce false interruptions

2. **Hallucination Prevention:**
   - Added explicit instructions to NEVER make up details
   - Listed common mistakes to avoid (inventing names, topics, etc.)
   - Required verbatim facts only from transcript field

3. **Citation Enforcement:**
   - Every response about recordings MUST include [View recording](/limitless?highlight=ID)
   - Added multiple citation format options in the response data
   - Clear examples of proper citation format

4. **Full Transcript Access:**
   - Confirmed transcripts are 10,000+ characters (full conversations)
   - Using `markdown` field as primary transcript source
   - Added logging to verify transcript content is being sent to AI

## Verification Steps

1. Open the app and navigate to the AI Voice Assistant
2. Ask about past recordings using the test scenarios above
3. Verify:
   - AI doesn't cut off mid-sentence
   - Responses only include facts from actual transcripts
   - Every response includes clickable citation link
   - No hallucinated details (names, topics not in transcript)

## Logs to Monitor

Check the server logs for:
- `📝 [Limitless Service] First result data:` - Shows transcript length
- `🔍 LIMITLESS TOOL - Full response structure:` - Confirms data sent to AI
- `🗣️ AI Response Transcript:` - Shows complete AI response

## Chat AI Testing

The same improvements apply to the text-based chat AI. Test by:
1. Going to the chat interface
2. Typing: "What did I talk about in my recordings?"
3. Verify same accuracy standards as voice AI