from datetime import date

import psycopg2
from flask import request, g

from db import query_one, query_all, run_transaction
from utils.api_error import ApiError
from utils.auth import require_auth
from utils.response import success
from utils.validators import require_json


@require_auth(["LIBRARIAN"])
def borrow():
  body = require_json(request, ["reader_id", "book_copy_id", "librarian_id"])
  reader_id = int(body["reader_id"])
  book_copy_id = int(body["book_copy_id"])
  librarian_id = int(body["librarian_id"])

  # Ensure the librarian_id matches the logged-in user to prevent privilege confusion.
  if librarian_id != g.user["id"]:
    raise ApiError("librarian_id does not match authenticated user", 403)

  def tx(conn, cur):
    cur.execute("SELECT id FROM readers WHERE id = %s", (reader_id,))
    if cur.rowcount == 0:
      raise ApiError("Reader not found", 404)

    cur.execute(
      "SELECT id, status FROM book_copies WHERE id = %s",
      (book_copy_id,),
    )
    copy = cur.fetchone()
    if not copy:
      raise ApiError("Book copy not found", 404)
    if copy["status"] != "AVAILABLE":
      raise ApiError("Book copy is not available", 409)

    cur.execute(
      """
      SELECT 1
      FROM borrow_records
      WHERE reader_id = %s AND status = 'BORROWING' AND return_date IS NULL
      LIMIT 1
      """,
      (reader_id,),
    )
    active = cur.fetchone()
    if active:
      raise ApiError("Reader already has an active borrow", 409)

    record_id = None
    cur.execute(
      """
      INSERT INTO borrow_records (book_copy_id, reader_id, librarian_id, borrow_date, return_date, status)
      VALUES (%s,%s,%s,%s,NULL,'BORROWING')
      RETURNING id
      """,
      (book_copy_id, reader_id, librarian_id, date.today()),
    )
    record_id = cur.fetchone()["id"]

    cur.execute(
      "UPDATE book_copies SET status = 'BORROWED' WHERE id = %s",
      (book_copy_id,),
    )
    return {"borrow_id": record_id}

  # psycopg2 RealDictCursor isn’t guaranteed on tx cursors; we set it in run_transaction.
  try:
    created = run_transaction(tx)
  except psycopg2.errors.CheckViolation:
    raise ApiError("Invalid borrow operation", 409)
  return success(created, status_code=201)


@require_auth(["LIBRARIAN"])
def return_borrow():
  body = require_json(request, ["borrow_id"])
  borrow_id = int(body["borrow_id"])

  def tx(conn, cur):
    cur.execute(
      """
      SELECT id, book_copy_id
      FROM borrow_records
      WHERE id = %s AND status = 'BORROWING' AND return_date IS NULL
      """,
      (borrow_id,),
    )
    borrow = cur.fetchone()
    if not borrow:
      raise ApiError("Active borrow not found", 404)

    cur.execute(
      """
      UPDATE borrow_records
      SET return_date = %s, status = 'RETURNED'
      WHERE id = %s
      """,
      (date.today(), borrow_id),
    )
    cur.execute(
      "UPDATE book_copies SET status = 'AVAILABLE' WHERE id = %s",
      (borrow["book_copy_id"],),
    )
    return {"borrow_id": borrow_id, "returned": True}

  returned = run_transaction(tx)
  return success(returned, status_code=200)


@require_auth(["LIBRARIAN"])
def list_active_borrows():
  page = int(request.args.get("page", "1"))
  page_size = int(request.args.get("page_size", "50"))
  page = max(page, 1)
  page_size = min(max(page_size, 1), 100)
  offset = (page - 1) * page_size

  rows = query_all(
    """
    SELECT
      br.id,
      br.book_copy_id,
      br.reader_id,
      br.borrow_date,
      r.full_name AS reader_name,
      bt.title AS book_title
    FROM borrow_records br
    JOIN readers r ON r.id = br.reader_id
    JOIN book_copies bc ON bc.id = br.book_copy_id
    JOIN book_titles bt ON bt.id = bc.book_title_id
    WHERE br.status = 'BORROWING' AND br.return_date IS NULL
    ORDER BY br.id DESC
    LIMIT %s OFFSET %s
    """,
    (page_size, offset),
  )
  return success({"items": rows, "page": page, "page_size": page_size})


@require_auth(["LIBRARIAN"])
def list_borrows():
  page = int(request.args.get("page", "1"))
  page_size = int(request.args.get("page_size", "50"))
  page = max(page, 1)
  page_size = min(max(page_size, 1), 100)
  offset = (page - 1) * page_size

  rows = query_all(
    """
    SELECT
      br.id,
      br.book_copy_id,
      br.reader_id,
      br.librarian_id,
      br.borrow_date,
      br.return_date,
      br.status,
      r.full_name AS reader_name,
      COALESCE(u.full_name, u.username) AS librarian_name,
      bt.title AS book_title
    FROM borrow_records br
    JOIN readers r ON r.id = br.reader_id
    JOIN users u ON u.id = br.librarian_id
    JOIN book_copies bc ON bc.id = br.book_copy_id
    JOIN book_titles bt ON bt.id = bc.book_title_id
    ORDER BY br.id DESC
    LIMIT %s OFFSET %s
    """,
    (page_size, offset),
  )
  return success({"items": rows, "page": page, "page_size": page_size})

