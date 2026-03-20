from flask import Blueprint

from controllers.reports_controller import top_books, unreturned_readers

bp = Blueprint("reports", __name__)

@bp.get("/top-books")
def top_books_route():
  return top_books()


@bp.get("/unreturned")
def unreturned_route():
  return unreturned_readers()

