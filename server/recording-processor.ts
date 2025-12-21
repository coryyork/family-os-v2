import cron from 'node-cron';
import { db } from './db';
import { recordings, rooms } from '@shared/schema';
import { eq, or, and, lt, isNotNull, isNull } from 'drizzle-orm';
import { getRecording, getRecordingAccessLink, getTranscriptsForRoom, getTranscriptAccessLink, startBatchTranscription, getBatchJobStatus, getBatchJobAccessLinks, listAllTranscripts } from './daily';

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
      await fetchMissingTranscripts();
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
      await fetchMissingTranscripts();
    } catch (error) {
      console.error('❌ Error in initial recording check:', error);
    } finally {
      isProcessing = false;
    }
  }, 10000);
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

async function fetchMissingTranscripts(): Promise<void> {
  console.log('📝 Checking for recordings missing transcripts...');
  
  const recordingsWithoutTranscripts = await db
    .select({
      recording: recordings,
      room: rooms,
    })
    .from(recordings)
    .innerJoin(rooms, eq(recordings.roomId, rooms.id))
    .where(
      and(
        eq(recordings.status, 'ready'),
        isNotNull(recordings.videoUrl),
        isNull(recordings.transcriptUrl),
        isNotNull(recordings.dailyRecordingId)
      )
    )
    .limit(5);
  
  if (recordingsWithoutTranscripts.length === 0) {
    console.log('✅ No recordings missing transcripts');
    return;
  }
  
  console.log(`📝 Found ${recordingsWithoutTranscripts.length} recordings missing transcripts`);
  
  let transcriptsFound = 0;
  let batchJobsStarted = 0;
  
  // First, try to find transcripts from the room
  for (const { recording, room } of recordingsWithoutTranscripts) {
    if (!room.dailyRoomName) {
      console.log(`⚠️ Room ${room.id} has no Daily room name`);
      continue;
    }
    
    try {
      // Try to find transcripts for this room
      const transcripts = await getTranscriptsForRoom(room.dailyRoomName);
      
      if (transcripts && transcripts.length > 0) {
        const mostRecentTranscript = transcripts[0];
        const transcriptId = mostRecentTranscript.transcriptId || mostRecentTranscript.id;
        
        if (transcriptId) {
          const transcriptLink = await getTranscriptAccessLink(transcriptId);
          
          if (transcriptLink) {
            await db
              .update(recordings)
              .set({
                transcriptUrl: transcriptLink,
                dailyTranscriptId: transcriptId,
              })
              .where(eq(recordings.id, recording.id));
            
            transcriptsFound++;
            console.log(`✅ Recording ${recording.id} updated with transcript URL from room transcripts`);
            continue;
          }
        }
      }
      
      // If no transcript found via room, try batch transcription
      if (recording.dailyRecordingId && !recording.batchTranscriptJobId) {
        console.log(`📝 Starting batch transcription for recording ${recording.id} (Daily ID: ${recording.dailyRecordingId})`);
        const result = await startBatchTranscription(recording.dailyRecordingId);
        
        if (result.jobId) {
          await db
            .update(recordings)
            .set({
              batchTranscriptJobId: result.jobId,
            })
            .where(eq(recordings.id, recording.id));
          
          batchJobsStarted++;
          console.log(`✅ Batch transcription job started for recording ${recording.id}: ${result.jobId}`);
        } else if (result.error) {
          console.warn(`⚠️ Could not start batch transcription for recording ${recording.id}: ${result.error}`);
        }
      } else if (recording.batchTranscriptJobId) {
        // Check status of existing batch job
        console.log(`📝 Checking batch job status for recording ${recording.id}: ${recording.batchTranscriptJobId}`);
        const jobStatus = await getBatchJobStatus(recording.batchTranscriptJobId);
        
        if (jobStatus) {
          console.log(`📝 Batch job ${recording.batchTranscriptJobId} status: ${jobStatus.status}`);
          
          if (jobStatus.status === 'finished') {
            // Get the transcript access links
            const accessLinks = await getBatchJobAccessLinks(recording.batchTranscriptJobId);
            
            if (accessLinks?.transcription && accessLinks.transcription.length > 0) {
              // Prefer VTT format, then JSON, then TXT
              const vttLink = accessLinks.transcription.find(t => t.format === 'vtt')?.link;
              const jsonLink = accessLinks.transcription.find(t => t.format === 'json')?.link;
              const txtLink = accessLinks.transcription.find(t => t.format === 'txt')?.link;
              const transcriptUrl = vttLink || jsonLink || txtLink;
              
              if (transcriptUrl) {
                await db
                  .update(recordings)
                  .set({
                    transcriptUrl: transcriptUrl,
                  })
                  .where(eq(recordings.id, recording.id));
                
                transcriptsFound++;
                console.log(`✅ Recording ${recording.id} updated with transcript from batch job (${vttLink ? 'VTT' : jsonLink ? 'JSON' : 'TXT'})`);
              }
            } else {
              console.warn(`⚠️ Batch job finished but no transcription links for recording ${recording.id}`);
            }
          } else if (jobStatus.status === 'error' || jobStatus.error) {
            console.warn(`⚠️ Batch job failed for recording ${recording.id}: ${jobStatus.error}`);
            // Clear the job ID so we can retry
            await db
              .update(recordings)
              .set({
                batchTranscriptJobId: null,
              })
              .where(eq(recordings.id, recording.id));
          } else {
            console.log(`⏳ Batch job ${recording.batchTranscriptJobId} still ${jobStatus.status}`);
          }
        }
      }
    } catch (err) {
      console.error(`Error fetching transcript for recording ${recording.id}:`, err);
    }
  }
  
  console.log(`📝 Transcript check complete: ${transcriptsFound} transcripts found, ${batchJobsStarted} batch jobs started`);
}
