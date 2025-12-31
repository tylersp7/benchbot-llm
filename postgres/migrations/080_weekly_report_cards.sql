-- Migration: 080_weekly_report_cards
-- Description: Weekly report card grades and history
-- Created: 2024-12-31

-- ============================================================================
-- WEEKLY REPORT CARDS TABLE
-- ============================================================================
-- Stores weekly grades and metrics for each organization.
-- Used to track performance over time and power the weekly email.

CREATE TABLE IF NOT EXISTS weekly_report_cards (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  org_id TEXT NOT NULL REFERENCES orgs(org_id) ON DELETE CASCADE,

  -- Time period
  week_start DATE NOT NULL,
  week_end DATE NOT NULL,

  -- Overall grade
  grade CHAR(1) NOT NULL CHECK (grade IN ('A', 'B', 'C', 'D', 'F')),
  score INTEGER NOT NULL CHECK (score >= 0 AND score <= 100),

  -- Component scores (0-100 each)
  efficiency_score INTEGER NOT NULL CHECK (efficiency_score >= 0 AND efficiency_score <= 100),
  volume_score INTEGER NOT NULL CHECK (volume_score >= 0 AND volume_score <= 100),
  waste_score INTEGER NOT NULL CHECK (waste_score >= 0 AND waste_score <= 100),
  stability_score INTEGER NOT NULL CHECK (stability_score >= 0 AND stability_score <= 100),

  -- Key metrics for the week
  total_spend NUMERIC(18,2) NOT NULL DEFAULT 0,
  total_conversions INTEGER NOT NULL DEFAULT 0,
  avg_cpa NUMERIC(18,2),
  avg_roas NUMERIC(10,4),

  -- Week-over-week changes
  spend_change_pct NUMERIC(10,2),
  conversions_change_pct NUMERIC(10,2),
  cpa_change_pct NUMERIC(10,2),
  roas_change_pct NUMERIC(10,2),

  -- What changed (max 3 bullet points)
  what_changed JSONB NOT NULL DEFAULT '[]'::jsonb,
  -- Expected shape: [{ "type": "improvement"|"decline"|"neutral", "message": string }]

  -- Top recommendations (may be locked for free tier)
  recommendations JSONB NOT NULL DEFAULT '[]'::jsonb,
  -- Expected shape: [{ "title": string, "action": string, "impact": string, "locked": boolean }]

  -- Email tracking
  email_sent BOOLEAN DEFAULT false,
  email_sent_at TIMESTAMPTZ,
  email_opened BOOLEAN DEFAULT false,
  email_opened_at TIMESTAMPTZ,
  email_clicked BOOLEAN DEFAULT false,
  email_clicked_at TIMESTAMPTZ,

  -- Timestamps
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),

  -- Unique constraint: one report card per org per week
  CONSTRAINT unique_org_week UNIQUE (org_id, week_start)
);

-- ============================================================================
-- INDEXES
-- ============================================================================

-- For fetching report cards by org
CREATE INDEX IF NOT EXISTS idx_report_cards_org_id
  ON weekly_report_cards(org_id, week_start DESC);

-- For finding orgs that need emails sent
CREATE INDEX IF NOT EXISTS idx_report_cards_email_pending
  ON weekly_report_cards(email_sent, created_at)
  WHERE email_sent = false;

-- For grade analytics
CREATE INDEX IF NOT EXISTS idx_report_cards_grade
  ON weekly_report_cards(grade, week_start);

-- For trend analysis
CREATE INDEX IF NOT EXISTS idx_report_cards_org_date
  ON weekly_report_cards(org_id, week_start);

-- ============================================================================
-- HELPER FUNCTION: Get latest grade for an org
-- ============================================================================

CREATE OR REPLACE FUNCTION get_latest_report_card(p_org_id TEXT)
RETURNS weekly_report_cards AS $$
  SELECT *
  FROM weekly_report_cards
  WHERE org_id = p_org_id
  ORDER BY week_start DESC
  LIMIT 1;
$$ LANGUAGE sql STABLE;

-- ============================================================================
-- HELPER FUNCTION: Get grade trend (last 4 weeks)
-- ============================================================================

CREATE OR REPLACE FUNCTION get_grade_trend(p_org_id TEXT)
RETURNS TABLE (
  week_start DATE,
  grade CHAR(1),
  score INTEGER
) AS $$
  SELECT week_start, grade, score
  FROM weekly_report_cards
  WHERE org_id = p_org_id
  ORDER BY week_start DESC
  LIMIT 4;
$$ LANGUAGE sql STABLE;

-- ============================================================================
-- EMAIL PREFERENCES UPDATE
-- ============================================================================
-- Add weekly_report_card preference to orgs if not exists

DO $$
BEGIN
  -- Update existing email_preferences to include report_card preference
  UPDATE orgs
  SET email_preferences = email_preferences || '{"weekly_report_card": true}'::jsonb
  WHERE email_preferences IS NOT NULL
    AND NOT (email_preferences ? 'weekly_report_card');
END $$;

-- ============================================================================
-- COMMENTS
-- ============================================================================

COMMENT ON TABLE weekly_report_cards IS
  'Weekly performance grades for organizations, powering the report card email';

COMMENT ON COLUMN weekly_report_cards.grade IS
  'Letter grade A-F based on overall score';

COMMENT ON COLUMN weekly_report_cards.score IS
  'Numeric score 0-100 used to calculate grade';

COMMENT ON COLUMN weekly_report_cards.efficiency_score IS
  '40% weight: CPA improvements and ROAS gains';

COMMENT ON COLUMN weekly_report_cards.volume_score IS
  '20% weight: Conversion volume without overspending';

COMMENT ON COLUMN weekly_report_cards.waste_score IS
  '20% weight: Spend efficiency (inverted - lower waste is better)';

COMMENT ON COLUMN weekly_report_cards.stability_score IS
  '20% weight: Consistency of metrics (penalizes extreme swings)';
