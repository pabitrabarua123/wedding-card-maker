-- Preserve the admin's current allowance and the account's existing job history.
ALTER TABLE "AISettings" RENAME COLUMN "freeDailyLimit" TO "freeLifetimeLimit";
