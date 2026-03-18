-- Add credit balance and insights unlock to profiles
ALTER TABLE public.profiles
  ADD COLUMN IF NOT EXISTS ai_credits integer NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS has_insights boolean NOT NULL DEFAULT false;

-- Remove orphaned ad-free column
ALTER TABLE public.profiles DROP COLUMN IF EXISTS is_ad_free;
