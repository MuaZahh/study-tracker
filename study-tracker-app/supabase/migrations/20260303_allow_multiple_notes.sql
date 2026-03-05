-- Allow multiple notes per past paper (was unique, now non-unique)
DROP INDEX IF EXISTS idx_past_paper_notes_paper;
CREATE INDEX idx_past_paper_notes_paper ON past_paper_notes (past_paper_id);
