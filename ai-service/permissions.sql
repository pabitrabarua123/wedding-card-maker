-- Run once as the migration owner after creating a dedicated login named wedify_ai.
-- Set the login password in your database dashboard. Never expose these credentials to a browser.
GRANT USAGE ON SCHEMA public TO wedify_ai;
GRANT SELECT (id, input, status, attempts, "createdAt", "leaseUntil", result, settings),
      UPDATE (input, status, attempts, "leaseUntil", result, settings, error)
ON "GenerationJob" TO wedify_ai;
GRANT SELECT, INSERT, UPDATE ON "AIUsage", "AIWorker" TO wedify_ai;
CREATE POLICY ai_jobs_worker ON "GenerationJob" TO wedify_ai USING (true) WITH CHECK (true);
CREATE POLICY ai_usage_worker ON "AIUsage" TO wedify_ai USING (true) WITH CHECK (true);
CREATE POLICY ai_heartbeat_worker ON "AIWorker" TO wedify_ai USING (true) WITH CHECK (true);