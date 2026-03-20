import base64
import hashlib
import hmac
import json
import os
import time
from functools import wraps
from typing import Any, Callable, Dict, Optional

from flask import g, request

from .api_error import ApiError

SECRET = os.environ.get("APP_JWT_SECRET", "change-me")
TOKEN_TTL_SECONDS = int(os.environ.get("TOKEN_TTL_SECONDS", "86400"))  # 24h default


def _b64url_encode(raw: bytes) -> str:
  return base64.urlsafe_b64encode(raw).decode("utf-8").rstrip("=")


def _b64url_decode(s: str) -> bytes:
  padding = "=" * (-len(s) % 4)
  return base64.urlsafe_b64decode((s + padding).encode("utf-8"))


def create_token(user_id: int, username: str, role: str) -> str:
  payload: Dict[str, Any] = {
    "sub": str(user_id),
    "username": username,
    "role": role,
    "iat": int(time.time()),
    "exp": int(time.time()) + TOKEN_TTL_SECONDS,
  }
  payload_json = json.dumps(payload, separators=(",", ":"), sort_keys=True).encode("utf-8")
  payload_b64 = _b64url_encode(payload_json)

  sig = hmac.new(SECRET.encode("utf-8"), payload_b64.encode("utf-8"), hashlib.sha256).digest()
  sig_b64 = _b64url_encode(sig)
  return f"{payload_b64}.{sig_b64}"


def decode_token(token: str) -> Dict[str, Any]:
  try:
    payload_b64, sig_b64 = token.split(".", 1)
  except ValueError:
    raise ApiError("Invalid token", 401)

  expected_sig = hmac.new(
    SECRET.encode("utf-8"), payload_b64.encode("utf-8"), hashlib.sha256
  ).digest()
  actual_sig = _b64url_decode(sig_b64)
  if not hmac.compare_digest(expected_sig, actual_sig):
    raise ApiError("Invalid token signature", 401)

  payload_json = _b64url_decode(payload_b64)
  payload = json.loads(payload_json.decode("utf-8"))

  exp = int(payload.get("exp", 0))
  if exp < int(time.time()):
    raise ApiError("Token expired", 401)

  return payload


def require_auth(roles: Optional[list] = None):
  """
  Simple bearer token auth.
  Usage: @require_auth(["ADMIN"]) or @require_auth(["LIBRARIAN","ADMIN"])
  """
  def decorator(fn: Callable):
    @wraps(fn)
    def wrapper(*args, **kwargs):
      auth = request.headers.get("Authorization", "")
      parts = auth.split(" ", 1)
      if len(parts) != 2 or parts[0] != "Bearer":
        raise ApiError("Missing or invalid Authorization header", 401)
      payload = decode_token(parts[1])
      g.user = {
        "id": int(payload["sub"]),
        "username": payload["username"],
        "role": payload["role"],
      }
      if roles and g.user["role"] not in roles:
        raise ApiError("Forbidden", 403)
      return fn(*args, **kwargs)
    return wrapper
  return decorator

