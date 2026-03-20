import base64
import hashlib
import hmac
import os
from typing import Tuple


def hash_password(password: str) -> str:
  salt = os.urandom(16)
  # PBKDF2-HMAC-SHA256
  dk = hashlib.pbkdf2_hmac("sha256", password.encode("utf-8"), salt, 120000)
  return f"{base64.urlsafe_b64encode(salt).decode('utf-8')}${base64.urlsafe_b64encode(dk).decode('utf-8')}"


def verify_password(password: str, stored: str) -> bool:
  try:
    salt_b64, hash_b64 = stored.split("$", 1)
    salt = base64.urlsafe_b64decode(salt_b64.encode("utf-8"))
    expected = base64.urlsafe_b64decode(hash_b64.encode("utf-8"))
    dk = hashlib.pbkdf2_hmac("sha256", password.encode("utf-8"), salt, 120000)
    return hmac.compare_digest(dk, expected)
  except Exception:
    return False

