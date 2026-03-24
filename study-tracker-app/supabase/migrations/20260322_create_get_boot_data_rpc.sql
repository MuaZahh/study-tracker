-- RPC function that fetches all boot data in a single round trip.
-- Replaces 4 parallel Supabase calls (chapters, study_sessions, timer_sessions, flashcard_counts)
-- plus 1 profile query, reducing boot latency from ~5 round trips to 1.

CREATE OR REPLACE FUNCTION get_boot_data()
RETURNS json
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  result json;
  uid uuid := auth.uid();
BEGIN
  IF uid IS NULL THEN
    RAISE EXCEPTION 'Not authenticated';
  END IF;

  SELECT json_build_object(
    'chapters', COALESCE((
      SELECT json_agg(row_to_json(c))
      FROM (
        SELECT c.id, c.subject_id, c.name, c.topicals_completed, c.sort_order, c.created_at, c.updated_at
        FROM chapters c
        WHERE c.subject_id IN (SELECT s.id FROM subjects s WHERE s.user_id = uid)
        ORDER BY c.sort_order ASC
      ) c
    ), '[]'::json),

    'study_sessions', COALESCE((
      SELECT json_agg(row_to_json(ss))
      FROM (
        SELECT ss.id, ss.subject_id, ss.chapter_id, ss.chapter_name, ss.study_date, ss.revisions, ss.created_at, ss.purged_completed_count
        FROM study_sessions ss
        WHERE ss.subject_id IN (SELECT s.id FROM subjects s WHERE s.user_id = uid)
        ORDER BY ss.study_date DESC
      ) ss
    ), '[]'::json),

    'timer_sessions', COALESCE((
      SELECT json_agg(row_to_json(ts))
      FROM (
        SELECT ts.id, ts.subject_id, ts.name, ts.duration_seconds, ts.mode, ts.started_at, ts.created_at
        FROM study_timer_sessions ts
        WHERE ts.subject_id IN (SELECT s.id FROM subjects s WHERE s.user_id = uid)
        ORDER BY ts.created_at DESC
      ) ts
    ), '[]'::json),

    'flashcard_counts', COALESCE((
      SELECT json_agg(json_build_object('subject_id', fc.subject_id, 'count', fc.cnt))
      FROM (
        SELECT f.subject_id, COUNT(*)::int AS cnt
        FROM flashcards f
        WHERE f.user_id = uid
        GROUP BY f.subject_id
      ) fc
    ), '[]'::json),

    'profile', (
      SELECT json_build_object('weekly_goal_hours', COALESCE(p.weekly_goal_hours, 10))
      FROM profiles p
      WHERE p.id = uid
    )
  ) INTO result;

  RETURN result;
END;
$$;
