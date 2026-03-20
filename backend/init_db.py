import os
from typing import Optional

import psycopg2
from psycopg2 import sql
from utils.password import hash_password


SCHEMA_SQL = """
-- Library Management System schema (Flask + PostgreSQL)
-- Business rules are enforced in application code; the DB enforces referential integrity.

CREATE TABLE IF NOT EXISTS users (
  id SERIAL PRIMARY KEY,
  username VARCHAR(50) UNIQUE NOT NULL,
  password VARCHAR(255) NOT NULL,
  role VARCHAR(20) NOT NULL CHECK (role IN ('ADMIN', 'LIBRARIAN')),
  full_name VARCHAR(200) NOT NULL DEFAULT 'Unknown',
  created_at TIMESTAMP NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS readers (
  id SERIAL PRIMARY KEY,
  full_name VARCHAR(200) NOT NULL,
  class_name VARCHAR(100) NOT NULL,
  date_of_birth DATE,
  gender VARCHAR(20)
);

CREATE TABLE IF NOT EXISTS categories (
  id SERIAL PRIMARY KEY,
  name VARCHAR(200) NOT NULL,
  description TEXT
);

CREATE TABLE IF NOT EXISTS book_titles (
  id SERIAL PRIMARY KEY,
  title VARCHAR(300) NOT NULL,
  publisher VARCHAR(200),
  pages INT,
  size VARCHAR(50),
  author VARCHAR(200),
  category_id INT REFERENCES categories(id) ON DELETE RESTRICT
);

CREATE TABLE IF NOT EXISTS book_copies (
  id SERIAL PRIMARY KEY,
  book_title_id INT REFERENCES book_titles(id) ON DELETE RESTRICT,
  status VARCHAR(20) NOT NULL CHECK (status IN ('AVAILABLE', 'BORROWED')),
  import_date DATE NOT NULL DEFAULT CURRENT_DATE
);

CREATE TABLE IF NOT EXISTS borrow_records (
  id SERIAL PRIMARY KEY,
  book_copy_id INT REFERENCES book_copies(id) ON DELETE RESTRICT,
  reader_id INT REFERENCES readers(id) ON DELETE RESTRICT,
  librarian_id INT REFERENCES users(id) ON DELETE RESTRICT,
  borrow_date DATE NOT NULL DEFAULT CURRENT_DATE,
  return_date DATE,
  status VARCHAR(20) NOT NULL CHECK (status IN ('BORROWING', 'RETURNED'))
);

-- Helpful indexes for common queries
CREATE INDEX IF NOT EXISTS idx_borrow_records_reader_active
  ON borrow_records(reader_id)
  WHERE status = 'BORROWING' AND return_date IS NULL;

CREATE INDEX IF NOT EXISTS idx_book_copies_status
  ON book_copies(status);

CREATE INDEX IF NOT EXISTS idx_borrow_records_borrow_date
  ON borrow_records(borrow_date);
"""


def env(name: str, default: Optional[str] = None, required: bool = False) -> str:
  value = os.environ.get(name, default)
  if required and not value:
    raise RuntimeError(f"Missing required env var: {name}")
  if value is None:
    raise RuntimeError(f"Missing env var: {name}")
  return value


def connect(dbname: str):
  return psycopg2.connect(
    host=env("DB_HOST", "localhost"),
    port=int(env("DB_PORT", "5433")),
    dbname=dbname,
    user=env("DB_USER", "postgres"),
    password=env("DB_PASSWORD", "postgres"),
  )


def main():
  target_db = env("DB_NAME", "library_management")

  # Ensure DB exists (connect to the default "postgres" db first).
  conn_admin = connect("postgres")
  conn_admin.autocommit = True
  try:
    with conn_admin.cursor() as cur:
      cur.execute("SELECT 1 FROM pg_database WHERE datname = %s", (target_db,))
      exists = cur.fetchone() is not None
      if not exists:
        cur.execute(sql.SQL("CREATE DATABASE {}").format(sql.Identifier(target_db)))
        print(f"Created database: {target_db}")
      else:
        print(f"Database already exists: {target_db}")
  finally:
    conn_admin.close()

  # Apply schema.
  conn = connect(target_db)
  try:
    with conn.cursor() as cur:
      cur.execute(SCHEMA_SQL)
      # In case the table already existed without these columns,
      # add them safely and backfill.
      cur.execute(
        "ALTER TABLE users ADD COLUMN IF NOT EXISTS full_name VARCHAR(200) DEFAULT 'Unknown'"
      )
      cur.execute(
        "ALTER TABLE users ADD COLUMN IF NOT EXISTS created_at TIMESTAMP DEFAULT NOW()"
      )
      cur.execute("UPDATE users SET full_name = username WHERE full_name IS NULL")
      # Seed default accounts if users table is empty.
      cur.execute("SELECT COUNT(*) FROM users")
      user_count = int(cur.fetchone()[0] or 0)
      if user_count == 0:
        admin_username = os.environ.get("DEFAULT_ADMIN_USERNAME", "admin")
        admin_password = os.environ.get("DEFAULT_ADMIN_PASSWORD", "admin123")
        librarian_username = os.environ.get("DEFAULT_LIBRARIAN_USERNAME", "librarian")
        librarian_password = os.environ.get("DEFAULT_LIBRARIAN_PASSWORD", "librarian123")
        cur.execute(
          """
          INSERT INTO users (username, password, role, full_name)
          VALUES (%s, %s, 'ADMIN', %s)
          """,
          (admin_username, hash_password(admin_password), "Default Admin"),
        )
        cur.execute(
          """
          INSERT INTO users (username, password, role, full_name)
          VALUES (%s, %s, 'LIBRARIAN', %s)
          """,
          (librarian_username, hash_password(librarian_password), "Default Librarian"),
        )
        print("Seeded default users: admin/admin123, librarian/librarian123")
    conn.commit()
    print("Schema applied successfully.")
  finally:
    conn.close()


if __name__ == "__main__":
  main()

