"""
app.py — Main Flask application entry point
DecentraFund: Decentralized Donation & Fundraising Platform
"""

from flask import Flask
from flask_cors import CORS
from flask_jwt_extended import JWTManager
from pymongo import MongoClient
from dotenv import load_dotenv
import os

# Load environment variables
load_dotenv()

# ─── App Factory ───────────────────────────────────────────────────────────────

def create_app():
    app = Flask(__name__, static_folder="../frontend", static_url_path="")
    
    # Config
    jwt_secret = os.getenv("JWT_SECRET")
    if not jwt_secret:
        raise RuntimeError("JWT_SECRET environment variable is not set. Add it to your .env file.")
    app.config["JWT_SECRET_KEY"] = jwt_secret
    app.config["JWT_ACCESS_TOKEN_EXPIRES"] = 86400  # 24 hours
    app.config["MAX_CONTENT_LENGTH"] = 16 * 1024 * 1024  # 16MB max upload

    # Extensions
    CORS(app, origins=["http://localhost:3000", "http://127.0.0.1:5000", "*"])
    JWTManager(app)

    # MongoDB connection
    mongo_uri = os.getenv("MONGO_URI", "mongodb://localhost:27017/decentrafund")
    client = MongoClient(mongo_uri)
    app.db = client.get_default_database()
    print(f"✅ Connected to MongoDB: {app.db.name}")

    # Register blueprints (route modules)
    from routes.auth import auth_bp
    from routes.campaigns import campaigns_bp
    from routes.donations import donations_bp
    from routes.reviews import reviews_bp
    from routes.admin import admin_bp
    from routes.recommendations import rec_bp

    app.register_blueprint(auth_bp,        url_prefix="/api/auth")
    app.register_blueprint(campaigns_bp,   url_prefix="/api/campaigns")
    app.register_blueprint(donations_bp,   url_prefix="/api/donations")
    app.register_blueprint(reviews_bp,     url_prefix="/api/reviews")
    app.register_blueprint(admin_bp,       url_prefix="/api/admin")
    app.register_blueprint(rec_bp,         url_prefix="/api/recommendations")

    # Serve frontend SPA for all non-API routes
    @app.route("/")
    @app.route("/<path:path>")
    def serve_frontend(path=""):
        return app.send_static_file("index.html")

    return app


if __name__ == "__main__":
    app = create_app()
    app.run(debug=True, port=5000, host="0.0.0.0")
