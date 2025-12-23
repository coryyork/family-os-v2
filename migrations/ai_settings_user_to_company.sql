-- AI Settings Migration: user_id → company_id
-- Run this BEFORE deploying the new code to production
-- 
-- This script safely migrates ai_settings from user-level to company-level:
-- 1. Adds company_id column
-- 2. Populates it by looking up each user's company
-- 3. Consolidates duplicate company settings (keeps most recent)
-- 4. Drops deprecated columns
-- 5. Drops user_id column
-- 6. Adds unique constraint on company_id

-- Step 1: Add company_id column (nullable initially)
ALTER TABLE ai_settings 
ADD COLUMN IF NOT EXISTS company_id VARCHAR;

-- Step 2: Populate company_id from users table
UPDATE ai_settings 
SET company_id = users.company_id 
FROM users 
WHERE ai_settings.user_id = users.id 
AND ai_settings.company_id IS NULL;

-- Step 3: Delete any orphaned records where user doesn't exist
DELETE FROM ai_settings 
WHERE company_id IS NULL;

-- Step 4: Handle duplicate companies - keep the most recently updated settings
-- First, identify and delete duplicates (keep newest by updated_at)
DELETE FROM ai_settings a
USING ai_settings b
WHERE a.company_id = b.company_id 
  AND a.id <> b.id
  AND (a.updated_at < b.updated_at 
       OR (a.updated_at = b.updated_at AND a.id < b.id));

-- Step 5: Drop deprecated columns if they exist
ALTER TABLE ai_settings DROP COLUMN IF EXISTS custom_intro;
ALTER TABLE ai_settings DROP COLUMN IF EXISTS default_team_id;
ALTER TABLE ai_settings DROP COLUMN IF EXISTS voice_enabled;
ALTER TABLE ai_settings DROP COLUMN IF EXISTS voice_selection;
ALTER TABLE ai_settings DROP COLUMN IF EXISTS voice_personality;
ALTER TABLE ai_settings DROP COLUMN IF EXISTS voice_instructions;
ALTER TABLE ai_settings DROP COLUMN IF EXISTS voice_intro_line;

-- Step 6: Drop the user_id column
ALTER TABLE ai_settings DROP COLUMN IF EXISTS user_id;

-- Step 7: Make company_id NOT NULL
ALTER TABLE ai_settings ALTER COLUMN company_id SET NOT NULL;

-- Step 8: Add unique constraint on company_id (if not exists)
DO $$ 
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint 
    WHERE conname = 'ai_settings_company_id_unique'
  ) THEN
    ALTER TABLE ai_settings ADD CONSTRAINT ai_settings_company_id_unique UNIQUE (company_id);
  END IF;
END $$;

-- Step 9: Add foreign key constraint to companies table (if not exists)
DO $$ 
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint 
    WHERE conname = 'ai_settings_company_id_fkey'
  ) THEN
    ALTER TABLE ai_settings 
    ADD CONSTRAINT ai_settings_company_id_fkey 
    FOREIGN KEY (company_id) REFERENCES companies(id);
  END IF;
END $$;

-- Verify the migration
SELECT 
  'Migration complete! ' || COUNT(*) || ' company AI settings records.' as result
FROM ai_settings;
