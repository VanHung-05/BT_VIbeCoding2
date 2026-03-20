from flask import g, request

from db import query_all
from utils.auth import require_auth
from utils.response import success


@require_auth(["LIBRARIAN", "ADMIN"])
def top_books():
  limit = int(request.args.get("limit", "10"))
  limit = max(1, min(limit, 50))
  if g.user["role"] == "LIBRARIAN":
    rows = query_all(
      """
      SELECT
        bt.id AS book_title_id,
        bt.title,
        COUNT(br.id) AS borrow_count
      FROM borrow_records br
      JOIN book_copies bc ON bc.id = br.book_copy_id
      JOIN book_titles bt ON bt.id = bc.book_title_id
      WHERE br.librarian_id = %s
      GROUP BY bt.id, bt.title
      ORDER BY borrow_count DESC
      LIMIT %s
      """,
      (g.user["id"], limit),
    )
  else:
    rows = query_all(
      """
      SELECT
        bt.id AS book_title_id,
        bt.title,
        COUNT(br.id) AS borrow_count
      FROM borrow_records br
      JOIN book_copies bc ON bc.id = br.book_copy_id
      JOIN book_titles bt ON bt.id = bc.book_title_id
      GROUP BY bt.id, bt.title
      ORDER BY borrow_count DESC
      LIMIT %s
      """,
      (limit,),
    )
  return success({"items": rows})


@require_auth(["LIBRARIAN", "ADMIN"])
def unreturned_readers():
  page = int(request.args.get("page", "1"))
  page_size = int(request.args.get("page_size", "20"))
  page = max(page, 1)
  page_size = min(max(page_size, 1), 100)
  offset = (page - 1) * page_size

  if g.user["role"] == "LIBRARIAN":
    rows = query_all(
      """
      SELECT
        br.id,
        r.id AS reader_id,
        r.full_name,
        r.class_name,
        bt.title AS book_title,
        br.borrow_date
      FROM borrow_records br
      JOIN readers r ON r.id = br.reader_id
      JOIN book_copies bc ON bc.id = br.book_copy_id
      JOIN book_titles bt ON bt.id = bc.book_title_id
      WHERE br.status = 'BORROWING'
        AND br.return_date IS NULL
        AND br.librarian_id = %s
      ORDER BY br.borrow_date DESC, br.id DESC
      LIMIT %s OFFSET %s
      """,
      (g.user["id"], page_size, offset),
    )
  else:
    rows = query_all(
      """
      SELECT
        br.id,
        r.id AS reader_id,
        r.full_name,
        r.class_name,
        bt.title AS book_title,
        br.borrow_date
      FROM borrow_records br
      JOIN readers r ON r.id = br.reader_id
      JOIN book_copies bc ON bc.id = br.book_copy_id
      JOIN book_titles bt ON bt.id = bc.book_title_id
      WHERE br.status = 'BORROWING' AND br.return_date IS NULL
      ORDER BY br.borrow_date DESC, br.id DESC
      LIMIT %s OFFSET %s
      """,
      (page_size, offset),
    )
  return success({"items": rows, "page": page, "page_size": page_size})

