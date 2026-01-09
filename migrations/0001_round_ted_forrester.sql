-- Add missing core_focus_purpose column to companies table
ALTER TABLE "companies" ADD COLUMN IF NOT EXISTS "core_focus_purpose" text;