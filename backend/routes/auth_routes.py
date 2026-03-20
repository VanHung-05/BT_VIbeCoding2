from flask import Blueprint, request

from controllers.auth_controller import login
from utils.response import success

bp = Blueprint("auth", __name__)


@bp.post("/login")
def login_route():
  return login()

