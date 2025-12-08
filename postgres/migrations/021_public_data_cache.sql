-- Public data fetch log for throttling external calls

CREATE TABLE IF NOT EXISTS public_data_fetch_log (
  id BIGSERIAL PRIMARY KEY,
  category TEXT,
  fetched_at TIMESTAMPTZ DEFAULT now(),
  status TEXT,
  metadata JSONB DEFAULT '{}'::jsonb
);

CREATE INDEX IF NOT EXISTS public_data_fetch_log_recent
  ON public_data_fetch_log(fetched_at DESC, category);

-- RLS: service_role only
ALTER TABLE public_data_fetch_log ENABLE ROW LEVEL SECURITY;
CREATE POLICY public_data_fetch_log_rw ON public_data_fetch_log
  FOR ALL USING (auth.role() = 'service_role') WITH CHECK (auth.role() = 'service_role');
