CREATE TABLE IF NOT EXISTS "user_workspace_sync" (
  "user_id" uuid PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  "email" text NOT NULL,
  "local_account_id" text,
  "local_username" text,
  "payload" jsonb NOT NULL,
  "counts" jsonb NOT NULL,
  "synced_at" timestamptz NOT NULL DEFAULT now()
);
--> statement-breakpoint
ALTER TABLE "user_workspace_sync" ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE "user_workspace_sync" TO authenticated;
--> statement-breakpoint
DROP POLICY IF EXISTS "Users can manage own workspace sync" ON "user_workspace_sync";
--> statement-breakpoint
CREATE POLICY "Users can manage own workspace sync"
  ON "user_workspace_sync"
  FOR ALL
  TO authenticated
  USING (auth.uid() = user_id)
  WITH CHECK (auth.uid() = user_id);
