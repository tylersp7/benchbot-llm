-- 051_widget_id_text_positions.sql
-- Allow text-based widget identifiers in user_widget_positions

ALTER TABLE user_widget_positions
  ALTER COLUMN widget_id TYPE TEXT USING widget_id::text;

-- Preserve uniqueness on org/widget_id pairs
ALTER TABLE user_widget_positions
  ALTER COLUMN widget_id SET NOT NULL;

-- No index change needed; idx_user_widget_positions_org_id still applies.
