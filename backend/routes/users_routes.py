from flask import Blueprint

from controllers.users_controller import list_users, create_user, update_user, delete_user
from utils.auth import require_auth

bp = Blueprint("users", __name__)


@bp.get("/users")
def users_list():
  return list_users()


@bp.post("/users")
def users_create():
  return create_user()


@bp.put("/users/<int:user_id>")
def users_update(user_id: int):
  return update_user(user_id)


@bp.delete("/users/<int:user_id>")
def users_delete(user_id: int):
  return delete_user(user_id)

