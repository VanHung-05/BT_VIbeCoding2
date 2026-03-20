import traceback

from pathlib import Path
from flask import Flask, jsonify, send_from_directory, redirect

from utils.api_error import ApiError

from routes.auth_routes import bp as auth_bp
from routes.users_routes import bp as users_bp
from routes.readers_routes import bp as readers_bp
from routes.categories_routes import bp as categories_bp
from routes.books_routes import bp as books_bp
from routes.borrow_routes import bp as borrow_bp
from routes.reports_routes import bp as reports_bp
from routes.stats_routes import bp as stats_bp


def create_app():
  app = Flask(__name__)

  frontend_dir = Path(__file__).resolve().parent.parent / "frontend"
  frontend_assets_dir = frontend_dir / "assets"

  @app.get("/")
  def index():
    return redirect("/login", code=302)

  @app.get("/login")
  def login_page():
    return send_from_directory(str(frontend_dir), "login.html")

  @app.get("/app")
  def app_page():
    return send_from_directory(str(frontend_dir), "overview.html")

  @app.get("/app/<string:page>")
  def app_sub_page(page: str):
    allowed = {
      "overview": "overview.html",
      "books": "books.html",
      "copies": "copies.html",
      "categories": "categories.html",
      "readers": "readers.html",
      "borrow": "borrow.html",
      "reports": "reports.html",
      "staff": "staff.html",
    }
    target = allowed.get(page)
    if not target:
      return redirect("/app", code=302)
    return send_from_directory(str(frontend_dir), target)

  @app.get("/assets/<path:filename>")
  def assets(filename: str):
    return send_from_directory(str(frontend_assets_dir), filename)

  @app.get("/favicon.ico")
  def favicon():
    return ("", 204)

  @app.get("/health")
  def health():
    return jsonify({"success": True, "data": {"ok": True}})

  app.register_blueprint(auth_bp, url_prefix="")
  app.register_blueprint(users_bp, url_prefix="")
  app.register_blueprint(readers_bp, url_prefix="")
  app.register_blueprint(categories_bp, url_prefix="")
  app.register_blueprint(books_bp, url_prefix="")
  app.register_blueprint(borrow_bp, url_prefix="")
  app.register_blueprint(reports_bp, url_prefix="")
  app.register_blueprint(stats_bp, url_prefix="")

  @app.errorhandler(ApiError)
  def handle_api_error(err: ApiError):
    resp = {
      "success": False,
      "error": {"message": err.message, "details": err.details},
    }
    return jsonify(resp), err.status_code

  @app.errorhandler(Exception)
  def handle_exception(err: Exception):
    # Hide details in production; keep trace in dev.
    resp = {"success": False, "error": {"message": "Internal server error", "details": None}}
    if app.debug:
      traceback.print_exc()
    return jsonify(resp), 500

  return app


if __name__ == "__main__":
  import os

  port = int(os.environ.get("PORT", "5000"))
  debug = os.environ.get("FLASK_DEBUG", "1") == "1"
  app = create_app()
  app.run(host="0.0.0.0", port=port, debug=debug)

