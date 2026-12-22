import os
import psycopg
from dotenv import load_dotenv
from pathlib import Path

load_dotenv(Path(__file__).with_name(".env"))

database_url = os.getenv("AI_DATABASE_URL")

try:
    with psycopg.connect(database_url) as conn:
        with conn.cursor() as cur:
            cur.execute(
                "SELECT current_database(), current_user"
            )

            result = cur.fetchone()

            print("Connection successful!")
            print("Database:", result[0])
            print("User:", result[1])

except Exception as e:
    print("Connection failed:", e)