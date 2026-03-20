import os
import psycopg2
from contextlib import contextmanager
from typing import Any, Dict, Iterable, List, Optional, Tuple

DB_HOST = os.environ.get("DB_HOST", "localhost")
DB_PORT = int(os.environ.get("DB_PORT", "5433"))
DB_NAME = os.environ.get("DB_NAME", "library_management")
DB_USER = os.environ.get("DB_USER", "postgres")
DB_PASSWORD = os.environ.get("DB_PASSWORD", "postgres")


def _connect():
  return psycopg2.connect(
    host=DB_HOST,
    port=DB_PORT,
    dbname=DB_NAME,
    user=DB_USER,
    password=DB_PASSWORD,
  )


@contextmanager
def get_conn():
  conn = _connect()
  # For simple CRUD statements we rely on auto-commit.
  # Complex operations use `run_transaction()` which overrides autocommit.
  conn.autocommit = True
  try:
    yield conn
  finally:
    conn.close()


def _dict_cursor(conn):
  # RealDictCursor is convenient for returning JSON-ready dict rows.
  from psycopg2.extras import RealDictCursor
  return conn.cursor(cursor_factory=RealDictCursor)


def query_one(sql: str, params: Optional[Tuple[Any, ...]] = None) -> Optional[Dict[str, Any]]:
  with get_conn() as conn:
    with _dict_cursor(conn) as cur:
      cur.execute(sql, params)
      row = cur.fetchone()
      return row


def query_all(sql: str, params: Optional[Tuple[Any, ...]] = None) -> List[Dict[str, Any]]:
  with get_conn() as conn:
    with _dict_cursor(conn) as cur:
      cur.execute(sql, params)
      return cur.fetchall()


def execute(sql: str, params: Optional[Tuple[Any, ...]] = None) -> int:
  with get_conn() as conn:
    with _dict_cursor(conn) as cur:
      cur.execute(sql, params)
      return cur.rowcount


def execute_returning(
  sql: str, params: Optional[Tuple[Any, ...]] = None
) -> Optional[Dict[str, Any]]:
  with get_conn() as conn:
    with _dict_cursor(conn) as cur:
      cur.execute(sql, params)
      row = cur.fetchone()
      return row


def run_transaction(fn):
  """
  Run multiple statements atomically.
  `fn(conn, cur)` should return a value.
  """
  conn = _connect()
  from psycopg2.extras import RealDictCursor
  try:
    conn.autocommit = False
    with conn.cursor(cursor_factory=RealDictCursor) as cur:
      result = fn(conn, cur)
    conn.commit()
    return result
  except Exception:
    conn.rollback()
    raise
  finally:
    conn.close()

