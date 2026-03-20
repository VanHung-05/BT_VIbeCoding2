from flask import Blueprint

from controllers.borrow_controller import borrow, return_borrow, list_active_borrows, list_borrows

bp = Blueprint("borrow", __name__)

@bp.post("/borrow")
def borrow_route():
  return borrow()


@bp.post("/return")
def return_route():
  return return_borrow()


@bp.get("/borrows/active")
def borrows_active_route():
  return list_active_borrows()


@bp.get("/borrows")
def borrows_list_route():
  return list_borrows()

