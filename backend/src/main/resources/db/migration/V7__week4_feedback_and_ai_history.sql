-- Existing feedback, QR tokens and cached AI results are retained.
CREATE INDEX feedback_created_id_idx ON feedback(created_at DESC, id);
ALTER TABLE ai_summaries ADD COLUMN date_from date;
ALTER TABLE ai_summaries ADD COLUMN date_to date;
CREATE INDEX ai_summaries_history_idx ON ai_summaries(branch_id, date_from, date_to, created_at DESC);
