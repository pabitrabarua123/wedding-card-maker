-- Earlier generation jobs were created while AI was a paid feature.
ALTER TABLE "GenerationJob" ADD COLUMN "freeRequest" BOOLEAN NOT NULL DEFAULT false;
CREATE TABLE "AISettings" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "freeDailyLimit" INTEGER NOT NULL DEFAULT 2 CHECK ("freeDailyLimit" >= 0)
);
ALTER TABLE "AISettings" ENABLE ROW LEVEL SECURITY;
INSERT INTO "AISettings" ("id") VALUES ('global');
