from typing import Any, Dict, Iterable, Optional

from .api_error import ApiError


def require_json(req, fields: Iterable[str]) -> Dict[str, Any]:
  if not req.is_json:
    raise ApiError("Content-Type must be application/json", 415)
  body = req.get_json(silent=True) or {}
  missing = [f for f in fields if f not in body or body[f] is None or body[f] == ""]
  if missing:
    raise ApiError("Missing required fields", 400, {"fields": missing})
  return body


def require_int(value: Any, field_name: str) -> int:
  try:
    iv = int(value)
  except Exception:
    raise ApiError(f"Invalid integer for {field_name}", 400)
  return iv

