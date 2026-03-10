-- Add color_index column to subjects table
ALTER TABLE subjects ADD COLUMN IF NOT EXISTS color_index smallint;
