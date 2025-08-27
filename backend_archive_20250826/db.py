import psycopg2
import os

def get_connection():
    return psycopg2.connect(
        dbname=os.getenv("POSTGRES_DB"),
        user=os.getenv("POSTGRES_USER"),
        password=os.getenv("POSTGRES_PASSWORD"),
        host=os.getenv("POSTGRES_HOST"),
        port=os.getenv("POSTGRES_PORT")
    )

def log_report_to_db(client, summary, vertical):
    conn = get_connection()
    cur = conn.cursor()
    cur.execute(
        "INSERT INTO reports (client, summary, vertical) VALUES (%s, %s, %s)",
        (client, summary, vertical)
    )
    conn.commit()
    cur.close()
    conn.close()
