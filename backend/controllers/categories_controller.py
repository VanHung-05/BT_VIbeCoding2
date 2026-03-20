import psycopg2
from flask import request

from db import query_all, query_one, execute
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
def list_categories():
  page, page_size = _parse_pagination()
  offset = (page - 1) * page_size
  rows = query_all(
    """
    SELECT id, name, description
    FROM categories
    ORDER BY id ASC
    LIMIT %s OFFSET %s
    """,
    (page_size, offset),
  )
  total_row = query_one("SELECT COUNT(*) AS total FROM categories")
  total = total_row["total"]
  return success({"items": rows, "page": page, "page_size": page_size, "total": total})


@require_auth(["LIBRARIAN"])
def create_category():
  body = require_json(request, ["name"])
  created = query_one(
    """
    INSERT INTO categories (name, description)
    VALUES (%s, %s)
    RETURNING id, name, description
    """,
    (body["name"], body.get("description")),
  )
  return success(created, status_code=201)


@require_auth(["LIBRARIAN"])
def update_category(category_id: int):
  if not request.is_json:
    raise ApiError("Content-Type must be application/json", 415)
  body = request.get_json(silent=True) or {}
  allowed = {"name", "description"}
  unknown = [k for k in body.keys() if k not in allowed]
  if unknown:
    raise ApiError("Unknown fields", 400, {"fields": unknown})
  if not any(k in body for k in allowed):
    raise ApiError("No fields to update", 400)

  set_parts = []
  params = []
  for field in ["name", "description"]:
    if field in body:
      set_parts.append(f"{field} = %s")
      params.append(body[field])

  sql = f"""
    UPDATE categories
    SET {', '.join(set_parts)}
    WHERE id = %s
    RETURNING id, name, description
  """
  updated = query_one(sql, tuple(params + [category_id]))
  if not updated:
    raise ApiError("Category not found", 404)
  return success(updated)


@require_auth(["LIBRARIAN"])
def delete_category(category_id: int):
  try:
    rowcount = execute("DELETE FROM categories WHERE id = %s", (category_id,))
  except psycopg2.errors.ForeignKeyViolation:
    raise ApiError("Cannot delete category referenced by book titles", 409)

  if rowcount == 0:
    raise ApiError("Category not found", 404)
  return success({"ok": True})

