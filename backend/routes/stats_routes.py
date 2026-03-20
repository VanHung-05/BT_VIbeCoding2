from flask import Blueprint

from controllers.stats_controller import overview_stats

bp = Blueprint("stats", __name__)


@bp.get("/stats/overview")
def overview_route():
  return overview_stats()

