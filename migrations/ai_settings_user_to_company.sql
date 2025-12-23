-- AI Settings Migration: user_id → company_id
-- Run this BEFORE deploying the new code to production
-- 
-- This script safely migrates ai_settings from user-level to company-level.
-- It is IDEMPOTENT - safe to run multiple times.

-- Step 1: Add company_id column if it doesn't exist
ALTER TABLE ai_settings 
ADD COLUMN IF NOT EXISTS company_id VARCHAR;

-- Step 2: Populate company_id from users table (only if user_id column exists)
DO $$
BEGIN
  IF EXISTS (
    SELECT 1 FROM information_schema.columns 
    WHERE table_name = 'ai_settings' AND column_name = 'user_id'
  ) THEN
    UPDATE ai_settings 
    SET company_id = users.company_id 
    FROM users 
    WHERE ai_settings.user_id = users.id 
    AND ai_settings.company_id IS NULL;
    
    RAISE NOTICE 'Populated company_id from user_id lookup';
  ELSE
    RAISE NOTICE 'user_id column does not exist - skipping population step';
  END IF;
END $$;

-- Step 3: Delete any orphaned records where company_id is still NULL
DELETE FROM ai_settings 
WHERE company_id IS NULL;

-- Step 4: Handle duplicate companies - keep the most recently updated settings
-- Uses COALESCE to handle NULL updated_at timestamps
DELETE FROM ai_settings a
USING ai_settings b
WHERE a.company_id = b.company_id 
  AND a.id <> b.id
  AND (
    COALESCE(a.updated_at, '1970-01-01'::timestamp) < COALESCE(b.updated_at, '1970-01-01'::timestamp)
    OR (
      COALESCE(a.updated_at, '1970-01-01'::timestamp) = COALESCE(b.updated_at, '1970-01-01'::timestamp) 
      AND a.id < b.id
    )
  );

-- Step 5: Drop deprecated columns if they exist
ALTER TABLE ai_settings DROP COLUMN IF EXISTS custom_intro;
ALTER TABLE ai_settings DROP COLUMN IF EXISTS default_team_id;
ALTER TABLE ai_settings DROP COLUMN IF EXISTS voice_enabled;
ALTER TABLE ai_settings DROP COLUMN IF EXISTS voice_selection;
ALTER TABLE ai_settings DROP COLUMN IF EXISTS voice_personality;
ALTER TABLE ai_settings DROP COLUMN IF EXISTS voice_instructions;
ALTER TABLE ai_settings DROP COLUMN IF EXISTS voice_intro_line;

-- Step 6: Drop the user_id column if it exists
ALTER TABLE ai_settings DROP COLUMN IF EXISTS user_id;

-- Step 7: Make company_id NOT NULL (safe - we deleted all NULLs in step 3)
DO $$
BEGIN
  -- Check if column is already NOT NULL
  IF EXISTS (
    SELECT 1 FROM information_schema.columns 
    WHERE table_name = 'ai_settings' 
    AND column_name = 'company_id' 
    AND is_nullable = 'YES'
  ) THEN
    ALTER TABLE ai_settings ALTER COLUMN company_id SET NOT NULL;
    RAISE NOTICE 'Set company_id to NOT NULL';
  ELSE
    RAISE NOTICE 'company_id is already NOT NULL - skipping';
  END IF;
END $$;

-- Step 8: Add unique constraint on company_id (if not exists)
DO $$ 
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint 
    WHERE conname = 'ai_settings_company_id_unique'
  ) THEN
    ALTER TABLE ai_settings ADD CONSTRAINT ai_settings_company_id_unique UNIQUE (company_id);
    RAISE NOTICE 'Added unique constraint on company_id';
  ELSE
    RAISE NOTICE 'Unique constraint already exists - skipping';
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
    RAISE NOTICE 'Added foreign key constraint to companies table';
  ELSE
    RAISE NOTICE 'Foreign key constraint already exists - skipping';
  END IF;
END $$;

-- Verify the migration
SELECT 
  'Migration complete! ' || COUNT(*) || ' company AI settings records.' as result
FROM ai_settings;
