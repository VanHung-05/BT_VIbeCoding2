import psycopg2
from flask import request
from datetime import date

from db import execute, query_all, query_one, run_transaction
from utils.api_error import ApiError
from utils.auth import require_auth
from utils.response import success
from utils.validators import require_json


def _parse_pagination():
  page = int(request.args.get("page", "1"))
  page_size = int(request.args.get("page_size", "10"))
  page = max(page, 1)
  page_size = min(max(page_size, 1), 50)
  return page, page_size


@require_auth(["LIBRARIAN"])
def list_book_titles():
  page, page_size = _parse_pagination()
  offset = (page - 1) * page_size

  q = request.args.get("q")
  category_id = request.args.get("category_id")

  where = []
  params = []
  if q:
    where.append("(title ILIKE %s OR author ILIKE %s)")
    params.extend([f"%{q}%", f"%{q}%"])
  if category_id:
    where.append("category_id = %s")
    params.append(int(category_id))

  where_sql = ("WHERE " + " AND ".join(where)) if where else ""
  params.extend([page_size, offset])

  rows = query_all(
    f"""
    SELECT id, title, publisher, pages, size, author, category_id
    FROM book_titles
    {where_sql}
    ORDER BY id DESC
    LIMIT %s OFFSET %s
    """,
    tuple(params),
  )
  total_sql = f"SELECT COUNT(*) AS total FROM book_titles {where_sql}"
  total_row = query_one(total_sql, tuple(params[:-2]) if where else None)
  total = total_row["total"]
  return success({"items": rows, "page": page, "page_size": page_size, "total": total})


@require_auth(["LIBRARIAN"])
def create_book_title():
  body = require_json(request, ["title", "category_id"])
  title = body["title"]
  category_id = int(body["category_id"])

  category = query_one("SELECT id FROM categories WHERE id = %s", (category_id,))
  if not category:
    raise ApiError("Category not found", 404)

  created = query_one(
    """
    INSERT INTO book_titles (title, publisher, pages, size, author, category_id)
    VALUES (%s,%s,%s,%s,%s,%s)
    RETURNING id, title, publisher, pages, size, author, category_id
    """,
    (
      title,
      body.get("publisher"),
      body.get("pages"),
      body.get("size"),
      body.get("author"),
      category_id,
    ),
  )
  if not created:
    raise ApiError("Failed to create book title", 500)
  return success(created, status_code=201)


@require_auth(["LIBRARIAN"])
def update_book_title(book_title_id: int):
  if not request.is_json:
    raise ApiError("Content-Type must be application/json", 415)
  body = request.get_json(silent=True) or {}
  allowed = {"title", "publisher", "pages", "size", "author", "category_id"}
  unknown = [k for k in body.keys() if k not in allowed]
  if unknown:
    raise ApiError("Unknown fields", 400, {"fields": unknown})
  if not any(k in body for k in allowed):
    raise ApiError("No fields to update", 400)

  set_parts = []
  params = []
  if "category_id" in body:
    if body["category_id"] is not None:
      cat_id = int(body["category_id"])
      if not query_one("SELECT id FROM categories WHERE id = %s", (cat_id,)):
        raise ApiError("Category not found", 404)
  for field in ["title", "publisher", "pages", "size", "author", "category_id"]:
    if field in body:
      value = body[field]
      if field == "category_id" and value is not None:
        value = int(value)
      set_parts.append(f"{field} = %s")
      params.append(value)

  params.append(book_title_id)
  updated = query_one(
    f"""
    UPDATE book_titles
    SET {', '.join(set_parts)}
    WHERE id = %s
    RETURNING id, title, publisher, pages, size, author, category_id
    """,
    tuple(params),
  )
  if not updated:
    raise ApiError("Book title not found", 404)
  return success(updated)


@require_auth(["LIBRARIAN"])
def delete_book_title(book_title_id: int):
  try:
    rowcount = execute("DELETE FROM book_titles WHERE id = %s", (book_title_id,))
  except psycopg2.errors.ForeignKeyViolation:
    raise ApiError("Cannot delete book title with existing copies", 409)
  if rowcount == 0:
    raise ApiError("Book title not found", 404)
  return success({"ok": True})


@require_auth(["LIBRARIAN"])
def list_book_copies():
  page, page_size = _parse_pagination()
  offset = (page - 1) * page_size
  book_title_id = request.args.get("book_title_id")

  params = []
  where_sql = ""
  if book_title_id:
    where_sql = "WHERE book_title_id = %s"
    params.append(int(book_title_id))

  params.extend([page_size, offset])
  rows = query_all(
    f"""
    SELECT id, book_title_id, status, import_date
    FROM book_copies
    {where_sql}
    ORDER BY id DESC
    LIMIT %s OFFSET %s
    """,
    tuple(params),
  )
  total_row = query_one(
    f"SELECT COUNT(*) AS total FROM book_copies {where_sql}",
    tuple(params[:-2]) if book_title_id else None,
  )
  total = total_row["total"]
  return success({"items": rows, "page": page, "page_size": page_size, "total": total})


@require_auth(["LIBRARIAN"])
def add_book_copies():
  body = require_json(request, ["book_title_id"])
  book_title_id = int(body["book_title_id"])
  quantity = int(body.get("quantity") or 1)
  if quantity < 1:
    raise ApiError("quantity must be >= 1", 400)

  if not query_one("SELECT id FROM book_titles WHERE id = %s", (book_title_id,)):
    raise ApiError("Book title not found", 404)

  status = body.get("status") or "AVAILABLE"
  if status not in ("AVAILABLE", "BORROWED"):
    raise ApiError("Invalid status", 400)

  import_date = body.get("import_date") or date.today()

  def tx(conn, cur):
    inserted = []
    for _ in range(quantity):
      cur.execute(
        """
        INSERT INTO book_copies (book_title_id, status, import_date)
        VALUES (%s,%s,%s)
        RETURNING id, book_title_id, status, import_date
        """,
        (book_title_id, status, import_date),
      )
      inserted.append(cur.fetchone())
    return inserted

  inserted = run_transaction(tx)
  return success({"items": inserted}, status_code=201)


@require_auth(["LIBRARIAN"])
def update_book_copy(book_copy_id: int):
  if not request.is_json:
    raise ApiError("Content-Type must be application/json", 415)
  body = request.get_json(silent=True) or {}
  allowed = {"status", "import_date"}
  unknown = [k for k in body.keys() if k not in allowed]
  if unknown:
    raise ApiError("Unknown fields", 400, {"fields": unknown})
  if not any(k in body for k in allowed):
    raise ApiError("No fields to update", 400)

  set_parts = []
  params = []
  if "status" in body:
    status = body["status"]
    if status not in ("AVAILABLE", "BORROWED"):
      raise ApiError("Invalid status", 400)
    set_parts.append("status = %s")
    params.append(status)
  if "import_date" in body:
    set_parts.append("import_date = %s")
    params.append(body["import_date"])

  params.append(book_copy_id)
  updated = query_one(
    f"""
    UPDATE book_copies
    SET {', '.join(set_parts)}
    WHERE id = %s
    RETURNING id, book_title_id, status, import_date
    """,
    tuple(params),
  )
  if not updated:
    raise ApiError("Book copy not found", 404)
  return success(updated)


@require_auth(["LIBRARIAN"])
def delete_book_copy(book_copy_id: int):
  rowcount = execute("DELETE FROM book_copies WHERE id = %s", (book_copy_id,))
  if rowcount == 0:
    raise ApiError("Book copy not found", 404)
  return success({"ok": True})

