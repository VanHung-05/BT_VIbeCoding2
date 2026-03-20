from flask import request

from db import query_one
from utils.auth import create_token
from utils.api_error import ApiError
from utils.password import verify_password
from utils.validators import require_json
from utils.response import success


def login():
  body = require_json(request, ["username", "password"])
  username = body["username"]
  password = body["password"]

  user = query_one("SELECT * FROM users WHERE username = %s", (username,))
  if not user:
    raise ApiError("Invalid username or password", 401)

  if not verify_password(password, user["password"]):
    raise ApiError("Invalid username or password", 401)

  token = create_token(user_id=user["id"], username=user["username"], role=user["role"])
  return success({"token": token, "user": {"id": user["id"], "username": user["username"], "role": user["role"]}})

