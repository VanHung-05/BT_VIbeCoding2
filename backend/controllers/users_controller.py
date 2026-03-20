from typing import Any, Dict, Optional

import psycopg2
from flask import request

from db import execute, query_all, query_one
from utils.api_error import ApiError
from utils.auth import require_auth
from utils.password import hash_password
from utils.response import success
from utils.validators import require_json


def _parse_pagination():
  page = int(request.args.get("page", "1"))
  page_size = int(request.args.get("page_size", "10"))
  if page < 1:
    page = 1
  page_size = min(max(page_size, 1), 50)
  return page, page_size


@require_auth(["ADMIN"])
def list_users():
  page, page_size = _parse_pagination()
  offset = (page - 1) * page_size

  rows = query_all(
    """
    SELECT id, username, role, full_name AS "fullName", created_at
    FROM users
    ORDER BY id ASC
    LIMIT %s OFFSET %s
    """,
    (page_size, offset),
  )
  total_row = query_one("SELECT COUNT(*) AS total FROM users")
  total = total_row["total"]
  return success(
    {"items": rows, "page": page, "page_size": page_size, "total": total}
  )


@require_auth(["ADMIN"])
def create_user():
  body = require_json(request, ["username", "password", "role", "fullName"])
  username = body["username"]
  password = body["password"]
  role = body["role"]
  full_name = body["fullName"]
  if role not in ("ADMIN", "LIBRARIAN"):
    raise ApiError("Invalid role", 400)

  hashed = hash_password(password)
  try:
    created = query_one(
      """
      INSERT INTO users (username, password, role, full_name)
      VALUES (%s, %s, %s, %s)
      RETURNING id, username, role, full_name AS "fullName", created_at
      """,
      (username, hashed, role, full_name),
    )
  except psycopg2.errors.UniqueViolation:
    raise ApiError("Username already exists", 409)
  return success(created, status_code=201)


@require_auth(["ADMIN"])
def update_user(user_id: int):
  if not request.is_json:
    raise ApiError("Content-Type must be application/json", 415)
  body = request.get_json(silent=True) or {}

  allowed = {"username", "password", "role", "fullName"}
  unknown = [k for k in body.keys() if k not in allowed]
  if unknown:
    raise ApiError("Unknown fields", 400, {"fields": unknown})

  if not any(k in body for k in allowed):
    raise ApiError("No fields to update", 400)

  set_parts = []
  params = []
  if "username" in body:
    set_parts.append("username = %s")
    params.append(body["username"])
  if "password" in body and body["password"]:
    set_parts.append("password = %s")
    params.append(hash_password(body["password"]))
  if "role" in body:
    if body["role"] not in ("ADMIN", "LIBRARIAN"):
      raise ApiError("Invalid role", 400)
    set_parts.append("role = %s")
    params.append(body["role"])
  if "fullName" in body:
    set_parts.append("full_name = %s")
    params.append(body["fullName"])

  params.append(user_id)
  sql = (
    f"UPDATE users SET {', '.join(set_parts)} WHERE id = %s "
    'RETURNING id, username, role, full_name AS "fullName", created_at'
  )

  try:
    updated = query_one(sql, tuple(params))
  except psycopg2.errors.UniqueViolation:
    raise ApiError("Username already exists", 409)

  if not updated:
    raise ApiError("User not found", 404)
  return success(updated)


@require_auth(["ADMIN"])
def delete_user(user_id: int):
  try:
    # foreign key violations are handled as 409 for clarity
    rowcount = execute("DELETE FROM users WHERE id = %s", (user_id,))
  except psycopg2.errors.ForeignKeyViolation:
    raise ApiError("Cannot delete user referenced by borrow records", 409)

  if rowcount == 0:
    raise ApiError("User not found", 404)
  return success({"ok": True})

