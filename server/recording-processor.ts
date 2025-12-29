import cron from 'node-cron';
import { db } from './db';
import { recordings, rooms, liveMeetingSessions } from '@shared/schema';
import { eq, or, and, lt, isNotNull, isNull, desc } from 'drizzle-orm';
import { getRecording, getRecordingAccessLink, startBatchTranscription, getBatchProcessorJobStatus } from './daily';
import { meetingAssistant } from './meeting-assistant';

const POLL_INTERVAL_MINUTES = 10;
const MAX_PROCESSING_AGE_HOURS = 24;

let isProcessing = false;

export function initRecordingProcessor(): void {
  console.log('📹 Recording processor initialized');
}

export function startRecordingProcessor(): void {
  cron.schedule(`*/${POLL_INTERVAL_MINUTES} * * * *`, async () => {
    if (isProcessing) {
      console.log('⏭️ Recording processor already running, skipping');
      return;
    }

    isProcessing = true;
    try {
      await processStuckRecordings();
      await processRecordingsNeedingTranscripts();
    } catch (error) {
      console.error('❌ Error in recording processor:', error);
    } finally {
      isProcessing = false;
    }
  });
  
  console.log(`🚀 Recording processor started - runs every ${POLL_INTERVAL_MINUTES} minutes`);
  
  setTimeout(async () => {
    console.log('🔄 Running initial recording status check...');
    isProcessing = true;
    try {
      await processStuckRecordings();
      await processRecordingsNeedingTranscripts();
    } catch (error) {
      console.error('❌ Error in initial recording check:', error);
    } finally {
      isProcessing = false;
    }
  }, 10000);
}

async function processRecordingsNeedingTranscripts(): Promise<void> {
  console.log('🔄 Checking for recordings missing transcripts...');
  
  // Find ready recordings without transcripts that haven't had a batch job started yet
  // Exclude recordings already marked as no_audio or failed
  const recordingsWithoutTranscripts = await db
    .select()
    .from(recordings)
    .where(
      and(
        eq(recordings.status, 'ready'),
        isNull(recordings.transcriptUrl),
        isNotNull(recordings.dailyRecordingId),
        isNull(recordings.batchTranscriptJobId), // No batch job started yet
        or(
          isNull(recordings.transcriptStatus),
          eq(recordings.transcriptStatus, 'pending')
        ) // Only process if not already failed/no_audio
      )
    )
    .limit(5); // Process in small batches to avoid overloading the API
  
  if (recordingsWithoutTranscripts.length > 0) {
    console.log(`📝 Found ${recordingsWithoutTranscripts.length} recordings needing batch transcription`);
    
    for (const recording of recordingsWithoutTranscripts) {
      if (!recording.dailyRecordingId) continue;
      
      try {
        // Start a batch transcription job
        const result = await startBatchTranscription(recording.dailyRecordingId);
        
        if (result?.jobId) {
          // Mark that we've started a batch job for this recording
          await db
            .update(recordings)
            .set({
              batchTranscriptJobId: result.jobId,
            })
            .where(eq(recordings.id, recording.id));
          
          console.log(`✅ Started batch transcription for recording ${recording.id}`);
        }
      } catch (error) {
        console.error(`❌ Error starting batch transcription for recording ${recording.id}:`, error);
      }
    }
  }
  
  // Check status of in-progress batch transcription jobs
  const recordingsWithBatchJobs = await db
    .select()
    .from(recordings)
    .where(
      and(
        isNotNull(recordings.batchTranscriptJobId),
        isNull(recordings.transcriptUrl),
        isNotNull(recordings.dailyRecordingId)
      )
    )
    .limit(10);
  
  if (recordingsWithBatchJobs.length > 0) {
    console.log(`📝 Checking ${recordingsWithBatchJobs.length} recordings with pending batch transcription jobs`);
    
    for (const recording of recordingsWithBatchJobs) {
      if (!recording.batchTranscriptJobId) continue;
      
      try {
        // Check the batch processor status using the job ID
        const status = await getBatchProcessorJobStatus(recording.batchTranscriptJobId);
        
        if (status?.status === 'finished' && status.transcriptUrl) {
          // Job finished and we have the transcript URL - download and store the content
          let transcriptContent: string | null = null;
          
          try {
            console.log(`📥 Downloading transcript content for recording ${recording.id}...`);
            const transcriptResponse = await fetch(status.transcriptUrl);
            if (transcriptResponse.ok) {
              transcriptContent = await transcriptResponse.text();
              console.log(`✅ Downloaded transcript content (${transcriptContent.length} chars) for recording ${recording.id}`);
            } else {
              console.warn(`⚠️ Failed to download transcript: ${transcriptResponse.status} ${transcriptResponse.statusText}`);
            }
          } catch (downloadError) {
            console.error(`❌ Error downloading transcript content:`, downloadError);
          }
          
          await db
            .update(recordings)
            .set({
              transcriptUrl: status.transcriptUrl,
              transcriptContent: transcriptContent,
              transcriptStatus: 'ready',
              transcriptError: null,
            })
            .where(eq(recordings.id, recording.id));
          
          console.log(`✅ Updated recording ${recording.id} with batch transcript${transcriptContent ? ' (content saved)' : ' (URL only)'}`);
        } else if (status?.status === 'finished') {
          console.log(`⚠️ Job finished but no transcript URL retrieved for recording ${recording.id}`);
        } else if (status?.status === 'failed' || status?.status === 'error') {
          // Check if this is a "no audio" error - mark it as such and don't retry
          if (status.isNoAudio) {
            console.log(`🔇 Recording ${recording.id} has no audio content - marking as no_audio`);
            await db
              .update(recordings)
              .set({
                batchTranscriptJobId: null,
                transcriptStatus: 'no_audio',
                transcriptError: status.errorMessage || 'No audio detected in recording',
              })
              .where(eq(recordings.id, recording.id));
          } else {
            console.log(`❌ Batch transcription failed for recording ${recording.id}: ${status.errorMessage}`);
            // Mark as failed but allow retry
            await db
              .update(recordings)
              .set({
                batchTranscriptJobId: null,
                transcriptStatus: 'failed',
                transcriptError: status.errorMessage || 'Transcription failed',
              })
              .where(eq(recordings.id, recording.id));
          }
        } else {
          console.log(`⏳ Batch transcription still processing for recording ${recording.id} (status: ${status?.status})`);
        }
      } catch (error) {
        console.error(`❌ Error checking batch transcription status for recording ${recording.id}:`, error);
      }
    }
  }
}

async function processStuckRecordings(): Promise<void> {
  console.log('🔄 Checking for stuck recordings...');
  
  const cutoffTime = new Date(Date.now() - MAX_PROCESSING_AGE_HOURS * 60 * 60 * 1000);
  
  const stuckRecordings = await db
    .select()
    .from(recordings)
    .where(
      and(
        or(
          eq(recordings.status, 'processing'),
          eq(recordings.status, 'in_progress')
        ),
        isNotNull(recordings.dailyRecordingId)
      )
    );
  
  if (stuckRecordings.length === 0) {
    console.log('✅ No stuck recordings found');
    return;
  }
  
  console.log(`📹 Found ${stuckRecordings.length} recordings to check`);
  
  let updated = 0;
  let failed = 0;
  let stillProcessing = 0;
  
  for (const recording of stuckRecordings) {
    if (!recording.dailyRecordingId) continue;
    
    try {
      const dailyRecording = await getRecording(recording.dailyRecordingId);
      
      if (!dailyRecording) {
        console.log(`⚠️ Could not fetch Daily recording ${recording.dailyRecordingId}`);
        
        if (recording.startedAt && new Date(recording.startedAt) < cutoffTime) {
          await db
            .update(recordings)
            .set({ status: 'failed' })
            .where(eq(recordings.id, recording.id));
          failed++;
          console.log(`❌ Recording ${recording.id} marked as failed (too old)`);
        }
        continue;
      }
      
      console.log(`📹 Daily recording ${recording.dailyRecordingId} status: ${dailyRecording.status}`);
      
      if (dailyRecording.status === 'finished' || dailyRecording.download_link) {
        let downloadLink = dailyRecording.download_link;
        
        if (!downloadLink) {
          downloadLink = await getRecordingAccessLink(recording.dailyRecordingId);
        }
        
        if (downloadLink) {
          await db
            .update(recordings)
            .set({
              status: 'ready',
              videoUrl: downloadLink,
              durationSeconds: dailyRecording.duration || null,
            })
            .where(eq(recordings.id, recording.id));
          
          updated++;
          console.log(`✅ Recording ${recording.id} updated to ready with video URL`);

          try {
            const [room] = await db
              .select()
              .from(rooms)
              .where(eq(rooms.id, recording.roomId))
              .limit(1);

            if (room?.dailyRoomName && recording.startedAt) {
              const recordingStart = new Date(recording.startedAt);
              const oneHourBefore = new Date(recordingStart.getTime() - 60 * 60 * 1000);
              const oneHourAfter = new Date(recordingStart.getTime() + 60 * 60 * 1000);

              const [session] = await db
                .select()
                .from(liveMeetingSessions)
                .where(and(
                  eq(liveMeetingSessions.roomId, recording.roomId),
                  eq(liveMeetingSessions.dailyRoomName, room.dailyRoomName),
                  eq(liveMeetingSessions.isActive, false)
                ))
                .orderBy(desc(liveMeetingSessions.startedAt))
                .limit(1);

              if (session && session.startedAt) {
                const sessionStart = new Date(session.startedAt);
                if (sessionStart >= oneHourBefore && sessionStart <= oneHourAfter) {
                  await meetingAssistant.linkRecordingToSession(session.id, recording.id);
                  console.log(`🔗 Linked recording ${recording.id} to session ${session.id}`);
                } else {
                  console.log(`⏭️ Session ${session.id} timeframe mismatch, skipping link`);
                }
              }
            }
          } catch (linkError) {
            console.error(`⚠️ Error linking recording to session:`, linkError);
          }
        }
      } else if (dailyRecording.status === 'failed' || dailyRecording.status === 'error') {
        await db
          .update(recordings)
          .set({ status: 'failed' })
          .where(eq(recordings.id, recording.id));
        
        failed++;
        console.log(`❌ Recording ${recording.id} marked as failed`);
      } else {
        stillProcessing++;
        console.log(`⏳ Recording ${recording.id} still processing on Daily.co`);
      }
    } catch (err) {
      console.error(`Error checking recording ${recording.id}:`, err);
    }
  }
  
  console.log(`📹 Recording check complete: ${updated} updated, ${failed} failed, ${stillProcessing} still processing`);
}
