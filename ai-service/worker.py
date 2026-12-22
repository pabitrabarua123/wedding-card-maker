"""Run as a separate process. Jobs never hold database locks over a model call."""
import logging
import math
import os
import time
import uuid
from decimal import Decimal
from pathlib import Path

import psycopg
from dotenv import load_dotenv
from openai import OpenAI
from psycopg.rows import dict_row
from psycopg.types.json import Jsonb

from generator import generate

load_dotenv(Path(__file__).with_name(".env"))
MODEL = os.getenv("AI_TEXT_MODEL", "gpt-5.4-mini")
DAILY_BUDGET = int(Decimal(os.getenv("AI_DAILY_USD", "5")) * 1_000_000)
INPUT_RATE = Decimal(os.getenv("AI_INPUT_USD_PER_MILLION", "0.75"))
OUTPUT_RATE = Decimal(os.getenv("AI_OUTPUT_USD_PER_MILLION", "4.50"))


def cost(inputs, outputs):
    return math.ceil(inputs * INPUT_RATE + outputs * OUTPUT_RATE)


# The API restricts job JSON to 28 KB. Allow space for the schema and system instructions.
RESERVE = cost(40000, 1800)


def maintain(conn):
    conn.execute("""INSERT INTO "AIWorker" (id, "lastSeen") VALUES ('text', now())
                    ON CONFLICT (id) DO UPDATE SET "lastSeen"=now()""")
    conn.execute("""UPDATE "GenerationJob" SET input=NULL, result=NULL, settings='{}'::jsonb,
                    status=CASE WHEN status='ready' THEN 'expired'
                                WHEN status IN ('queued','running') THEN 'failed'
                                ELSE status END
                    WHERE "createdAt" < now()-interval '24 hours'
                      AND (input IS NOT NULL OR result IS NOT NULL OR settings <> '{}'::jsonb)""")
    conn.execute("""UPDATE "GenerationJob" SET status='failed', input=NULL, settings='{}'::jsonb, "leaseUntil"=NULL,
                    error='Generation timed out. Please try again.'
                    WHERE (status='running' AND "leaseUntil"<now()
                           AND (attempts>=2 OR "createdAt"<now()-interval '10 minutes'))
                       OR (status='queued' AND "createdAt"<now()-interval '10 minutes')""")


def claim(conn):
    with conn.transaction():
        job = conn.execute("""
            SELECT id, input, attempts FROM "GenerationJob"
            WHERE (status='queued' OR (status='running' AND "leaseUntil"<now() AND attempts<2))
              AND "createdAt">now()-interval '10 minutes'
            ORDER BY "createdAt" LIMIT 1 FOR UPDATE SKIP LOCKED
        """).fetchone()
        if not job:
            return None
        conn.execute("SELECT pg_advisory_xact_lock(731405)")
        spent = conn.execute("""SELECT COALESCE(SUM("microUsd"),0) AS total FROM "AIUsage"
                              WHERE "createdAt" >= date_trunc('day',now(),'UTC')""").fetchone()
        if spent["total"] + RESERVE > DAILY_BUDGET:
            conn.execute("""UPDATE "GenerationJob" SET status='failed', input=NULL, settings='{}'::jsonb,
                error='The daily AI budget is used up. Please try tomorrow.' WHERE id=%s""", (job["id"],))
            return None
        job["usage"] = str(uuid.uuid4())
        conn.execute("""INSERT INTO "AIUsage" (id,"jobId",model,"microUsd") VALUES (%s,%s,%s,%s)""",
                     (job["usage"], job["id"], MODEL, RESERVE))
        job["attempts"] += 1
        conn.execute("""UPDATE "GenerationJob" SET status='running',attempts=%s,
                     "leaseUntil"=now()+interval '2 minutes' WHERE id=%s""", (job["attempts"], job["id"]))
        return job


def process(conn, client, job):
    result, error, usage = None, None, None
    try:
        proposal, usage = generate(client, MODEL, job["input"])
        result = Jsonb(proposal.model_dump())
    except Exception as exc:
        # Provider errors can contain the prompt. Only log the exception class.
        logging.warning("Generation %s failed (%s)", job["id"], type(exc).__name__)
        error = "Could not create three matching invitations. Edit your description and try again."
    with conn.transaction():
        if usage:
            conn.execute("""UPDATE "AIUsage" SET "inputTokens"=%s, "outputTokens"=%s,
                         "microUsd"=%s WHERE id=%s""",
                         (usage.input_tokens, usage.output_tokens,
                          cost(usage.input_tokens, usage.output_tokens), job["usage"]))
        # A stale worker may never overwrite a replacement attempt.
        conn.execute("""UPDATE "GenerationJob" SET status=%s,result=%s,error=%s,
                     "leaseUntil"=NULL, input=NULL, settings=CASE WHEN %s THEN '{}'::jsonb ELSE settings END
                     WHERE id=%s AND status='running' AND attempts=%s""",
                     ("failed" if error else "ready", result, error, bool(error), job["id"], job["attempts"]))


def run():
    if not os.getenv("AI_DATABASE_URL") or not os.getenv("OPENAI_API_KEY"):
        raise SystemExit("Set AI_DATABASE_URL and OPENAI_API_KEY in ai-service/.env.")
    if INPUT_RATE <= 0 or OUTPUT_RATE <= 0 or DAILY_BUDGET < 0:
        raise SystemExit("Check the worker token rates and daily budget.")
    client = OpenAI(timeout=70, max_retries=0)
    while True:
        try:
            with psycopg.connect(os.environ["AI_DATABASE_URL"], autocommit=True,
                                 row_factory=dict_row, prepare_threshold=None, connect_timeout=10) as conn:
                next_maintenance = 0
                while True:
                    if time.monotonic() >= next_maintenance:
                        maintain(conn)
                        next_maintenance = time.monotonic() + 20
                    job = claim(conn)
                    if job:
                        process(conn, client, job)
                    else:
                        time.sleep(2)
        except psycopg.Error as exc:
            logging.error("Worker database unavailable (%s). Retrying.", type(exc).__name__)
            time.sleep(10)


if __name__ == "__main__":
    run()
