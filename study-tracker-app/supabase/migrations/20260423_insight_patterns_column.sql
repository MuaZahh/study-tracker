-- Cached AI insight extension: cross-card & past-paper pattern mining (optional JSON payload)
ALTER TABLE public.user_ai_insights
  ADD COLUMN IF NOT EXISTS insight_patterns jsonb DEFAULT NULL;

COMMENT ON COLUMN public.user_ai_insights.insight_patterns IS
  'AI-derived pattern blocks (concept_clusters, paper_recurring_themes); null for legacy rows';
