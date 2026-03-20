from typing import Any, Dict, Optional


def success(data: Any = None, status_code: int = 200):
  payload = {"success": True, "data": data}
  return payload, status_code


def failure(message: str, status_code: int = 400, details: Optional[Any] = None):
  payload: Dict[str, Any] = {"success": False, "error": {"message": message, "details": details}}
  return payload, status_code

