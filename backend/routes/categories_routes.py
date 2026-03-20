from flask import Blueprint

from controllers.categories_controller import (
  list_categories,
  create_category,
  update_category,
  delete_category,
)

bp = Blueprint("categories", __name__)


@bp.get("/categories")
def categories_list():
  return list_categories()


@bp.post("/categories")
def categories_create():
  return create_category()


@bp.put("/categories/<int:category_id>")
def categories_update(category_id: int):
  return update_category(category_id)


@bp.delete("/categories/<int:category_id>")
def categories_delete(category_id: int):
  return delete_category(category_id)

