"""
routes/auth.py — User authentication endpoints
POST /api/auth/register
POST /api/auth/login
GET  /api/auth/me
PUT  /api/auth/update-wallet
"""

from flask import Blueprint, request, jsonify, current_app
from flask_jwt_extended import create_access_token, jwt_required, get_jwt_identity
from models.schemas import create_user, verify_password
from bson import ObjectId
from datetime import datetime

auth_bp = Blueprint("auth", __name__)


def serialize_user(user: dict) -> dict:
    """Convert MongoDB user doc to JSON-safe dict."""
    return {
        "id": str(user["_id"]),
        "name": user["name"],
        "email": user["email"],
        "wallet_address": user.get("wallet_address"),
        "role": user.get("role", "user"),
        "interests": user.get("interests", []),
        "created_at": user["created_at"].isoformat()
    }


@auth_bp.route("/register", methods=["POST"])
def register():
    """Register a new user."""
    data = request.get_json()
    db = current_app.db

    # Validate required fields
    required = ["name", "email", "password"]
    for field in required:
        if not data.get(field):
            return jsonify({"error": f"'{field}' is required"}), 400

    # Check duplicate email
    if db.users.find_one({"email": data["email"].lower()}):
        return jsonify({"error": "Email already registered"}), 409

    # Create user document
    user = create_user(
        name=data["name"],
        email=data["email"],
        password=data["password"],
        wallet_address=data.get("wallet_address")
    )
    # Allow admin role only if the correct secret (from env) is provided
    import os
    admin_secret = os.getenv("ADMIN_REGISTRATION_SECRET")
    if admin_secret and data.get("admin_secret") == admin_secret:
        user["role"] = "admin"

    db.users.insert_one(user)

    # Generate JWT
    token = create_access_token(identity=str(user["_id"]))
    return jsonify({"token": token, "user": serialize_user(user)}), 201


@auth_bp.route("/login", methods=["POST"])
def login():
    """Login with email & password, returns JWT."""
    data = request.get_json()
    db = current_app.db

    user = db.users.find_one({"email": data.get("email", "").lower()})
    if not user:
        return jsonify({"error": "Invalid credentials"}), 401

    if not verify_password(data.get("password", ""), user["password_hash"]):
        return jsonify({"error": "Invalid credentials"}), 401

    if not user.get("is_active"):
        return jsonify({"error": "Account suspended"}), 403

    token = create_access_token(identity=str(user["_id"]))
    return jsonify({"token": token, "user": serialize_user(user)}), 200


@auth_bp.route("/me", methods=["GET"])
@jwt_required()
def get_me():
    """Get current authenticated user's profile."""
    user_id = get_jwt_identity()
    db = current_app.db
    user = db.users.find_one({"_id": ObjectId(user_id)})
    if not user:
        return jsonify({"error": "User not found"}), 404
    return jsonify({"user": serialize_user(user)}), 200


@auth_bp.route("/update-wallet", methods=["PUT"])
@jwt_required()
def update_wallet():
    """Link/update Ethereum wallet address."""
    user_id = get_jwt_identity()
    data = request.get_json()
    wallet = data.get("wallet_address", "").strip()

    if not wallet.startswith("0x") or len(wallet) != 42:
        return jsonify({"error": "Invalid Ethereum address"}), 400

    current_app.db.users.update_one(
        {"_id": ObjectId(user_id)},
        {"$set": {"wallet_address": wallet, "updated_at": datetime.utcnow()}}
    )
    return jsonify({"message": "Wallet updated successfully"}), 200


@auth_bp.route("/update-interests", methods=["PUT"])
@jwt_required()
def update_interests():
    """Update user interests for ML recommendations."""
    user_id = get_jwt_identity()
    data = request.get_json()
    interests = data.get("interests", [])

    current_app.db.users.update_one(
        {"_id": ObjectId(user_id)},
        {"$set": {"interests": interests, "updated_at": datetime.utcnow()}}
    )
    return jsonify({"message": "Interests updated"}), 200
