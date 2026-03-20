from flask import Blueprint

from controllers.books_controller import (
  list_book_titles,
  create_book_title,
  update_book_title,
  delete_book_title,
  list_book_copies,
  add_book_copies,
  update_book_copy,
  delete_book_copy,
)

bp = Blueprint("books", __name__)

# Book titles
@bp.get("/book-titles")
def book_titles_list_route():
  return list_book_titles()


@bp.post("/book-titles")
def book_titles_create_route():
  return create_book_title()


@bp.put("/book-titles/<int:book_title_id>")
def book_titles_update_route(book_title_id: int):
  return update_book_title(book_title_id)


@bp.delete("/book-titles/<int:book_title_id>")
def book_titles_delete_route(book_title_id: int):
  return delete_book_title(book_title_id)

# Book copies
@bp.get("/book-copies")
def book_copies_list_route():
  return list_book_copies()


@bp.post("/book-copies")
def book_copies_add_route():
  return add_book_copies()


@bp.put("/book-copies/<int:book_copy_id>")
def book_copies_update_route(book_copy_id: int):
  return update_book_copy(book_copy_id)


@bp.delete("/book-copies/<int:book_copy_id>")
def book_copies_delete_route(book_copy_id: int):
  return delete_book_copy(book_copy_id)

