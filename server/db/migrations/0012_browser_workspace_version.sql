-- Adds an optimistic-concurrency version to the per-user browser workspace row.
-- Browser writes use PATCH ... WHERE user_id = auth.uid() AND version = <expected>
-- and bump version by one; a zero-row result means another session wrote first.
ALTER TABLE "user_workspace_sync" ADD COLUMN IF NOT EXISTS "version" bigint NOT NULL DEFAULT 1;
