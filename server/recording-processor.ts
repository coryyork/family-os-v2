import cron from 'node-cron';
import { db } from './db';
import { recordings } from '@shared/schema';
import { eq, or, and, lt, isNotNull } from 'drizzle-orm';
import { getRecording, getRecordingAccessLink } from './daily';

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
