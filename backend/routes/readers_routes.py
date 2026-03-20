from flask import Blueprint

from controllers.readers_controller import (
  list_readers,
  create_reader,
  update_reader,
  delete_reader,
)

bp = Blueprint("readers", __name__)


@bp.get("/readers")
def readers_list():
  return list_readers()


@bp.post("/readers")
def readers_create():
  return create_reader()


@bp.put("/readers/<int:reader_id>")
def readers_update(reader_id: int):
  return update_reader(reader_id)


@bp.delete("/readers/<int:reader_id>")
def readers_delete(reader_id: int):
  return delete_reader(reader_id)

