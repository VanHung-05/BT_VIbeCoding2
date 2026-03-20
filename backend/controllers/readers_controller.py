from flask import request

from db import query_one, query_all, run_transaction
from utils.api_error import ApiError
from utils.auth import require_auth
from utils.password import hash_password
from utils.response import success
from utils.validators import require_json


def _parse_pagination():
  page = int(request.args.get("page", "1"))
  page_size = int(request.args.get("page_size", "10"))
  page = max(page, 1)
  page_size = min(max(page_size, 1), 50)
  return page, page_size


@require_auth(["LIBRARIAN"])
def list_readers():
  page, page_size = _parse_pagination()
  offset = (page - 1) * page_size

  rows = query_all(
    """
    SELECT id, full_name, class_name, date_of_birth, gender
    FROM readers
    ORDER BY id ASC
    LIMIT %s OFFSET %s
    """,
    (page_size, offset),
  )
  total_row = query_one("SELECT COUNT(*) AS total FROM readers")
  total = total_row["total"]
  return success({"items": rows, "page": page, "page_size": page_size, "total": total})


@require_auth(["LIBRARIAN"])
def create_reader():
  body = require_json(request, ["full_name", "class_name"])
  full_name = body["full_name"]
  class_name = body["class_name"]
  date_of_birth = body.get("date_of_birth")
  gender = body.get("gender")

  created = query_one(
    """
    INSERT INTO readers (full_name, class_name, date_of_birth, gender)
    VALUES (%s,%s,%s,%s)
    RETURNING id, full_name, class_name, date_of_birth, gender
    """,
    (full_name, class_name, date_of_birth, gender),
  )
  if not created:
    raise ApiError("Failed to create reader", 500)
  return success(created, status_code=201)


@require_auth(["LIBRARIAN"])
def update_reader(reader_id: int):
  allowed = {"full_name", "class_name", "date_of_birth", "gender"}
  if not request.is_json:
    raise ApiError("Content-Type must be application/json", 415)
  body = request.get_json(silent=True) or {}
  unknown = [k for k in body.keys() if k not in allowed]
  if unknown:
    raise ApiError("Unknown fields", 400, {"fields": unknown})
  if not any(k in body for k in allowed):
    raise ApiError("No fields to update", 400)

  set_parts = []
  params = []
  for field in ["full_name", "class_name", "date_of_birth", "gender"]:
    if field in body:
      set_parts.append(f"{field} = %s")
      params.append(body[field])

  sql = f"UPDATE readers SET {', '.join(set_parts)} WHERE id = %s RETURNING id, full_name, class_name, date_of_birth, gender"
  updated = query_one(sql, tuple(params + [reader_id]))
  if not updated:
    raise ApiError("Reader not found", 404)
  return success(updated)


@require_auth(["LIBRARIAN"])
def delete_reader(reader_id: int):
  def tx(conn, cur):
    cur.execute("SELECT id FROM readers WHERE id = %s", (reader_id,))
    if not cur.fetchone():
      raise ApiError("Reader not found", 404)

    cur.execute(
      """
      SELECT COUNT(*) AS cnt
      FROM borrow_records
      WHERE reader_id = %s AND status = 'BORROWING' AND return_date IS NULL
      """,
      (reader_id,),
    )
    active_row = cur.fetchone()
    if active_row and active_row["cnt"] > 0:
      raise ApiError("Cannot delete reader with active borrowed books", 409)

    # Đã trả hết thì xóa lịch sử mượn của độc giả trước để không vướng FK.
    cur.execute(
      "DELETE FROM borrow_records WHERE reader_id = %s",
      (reader_id,),
    )
    cur.execute("DELETE FROM readers WHERE id = %s", (reader_id,))
    return {"ok": True}

  run_transaction(tx)
  return success({"ok": True})

