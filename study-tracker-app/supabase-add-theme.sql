-- Add theme preference column to profiles table
-- Run this in Supabase SQL Editor
ALTER TABLE public.profiles
  ADD COLUMN theme text DEFAULT 'light' CHECK (theme IN ('light', 'dark'));
