-- Migration: 069_audio_summaries
-- Description: Track audio summary generation for dashboard insights

-- Audio summaries table to track generated audio files
CREATE TABLE IF NOT EXISTS audio_summaries (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    org_id TEXT NOT NULL REFERENCES orgs(org_id) ON DELETE CASCADE,

    -- Audio metadata
    summary_type TEXT NOT NULL DEFAULT 'dashboard', -- 'dashboard', 'report', 'insight'
    date_range_start DATE,
    date_range_end DATE,

    -- Generated content
    text_content TEXT NOT NULL, -- The text that was converted to speech
    audio_url TEXT, -- URL to stored audio file (S3/R2)
    audio_duration_seconds INTEGER, -- Duration of generated audio

    -- TTS settings
    voice TEXT NOT NULL DEFAULT 'alloy', -- OpenAI voice: alloy, echo, fable, onyx, nova, shimmer
    speed NUMERIC(3,2) DEFAULT 1.0, -- Playback speed multiplier

    -- Status tracking
    status TEXT NOT NULL DEFAULT 'pending', -- 'pending', 'generating', 'ready', 'failed'
    error_message TEXT,

    -- Metadata
    created_by TEXT NOT NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    completed_at TIMESTAMPTZ,

    CONSTRAINT valid_status CHECK (status IN ('pending', 'generating', 'ready', 'failed')),
    CONSTRAINT valid_voice CHECK (voice IN ('alloy', 'echo', 'fable', 'onyx', 'nova', 'shimmer')),
    CONSTRAINT valid_speed CHECK (speed >= 0.25 AND speed <= 4.0)
);

-- Index for fetching org's audio summaries
CREATE INDEX IF NOT EXISTS idx_audio_summaries_org_created
ON audio_summaries(org_id, created_at DESC);

-- Index for finding ready summaries quickly
CREATE INDEX IF NOT EXISTS idx_audio_summaries_status
ON audio_summaries(org_id, status)
WHERE status = 'ready';

-- Comment for documentation
COMMENT ON TABLE audio_summaries IS 'Tracks text-to-speech audio generation for dashboard summaries';
