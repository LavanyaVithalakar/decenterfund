"""
routes/admin.py — Admin panel endpoints (role=admin required)
GET  /api/admin/stats          — platform overview stats
GET  /api/admin/users          — list all users
PUT  /api/admin/users/<id>     — suspend/activate user
GET  /api/admin/campaigns      — list all campaigns (any status)
PUT  /api/admin/campaigns/<id> — change campaign status
"""

from flask import Blueprint, request, jsonify, current_app
from flask_jwt_extended import jwt_required, get_jwt_identity
from bson import ObjectId
from datetime import datetime
from functools import wraps

admin_bp = Blueprint("admin", __name__)


def admin_required(fn):
    """Decorator: requires authenticated user with role=admin."""
    @wraps(fn)
    @jwt_required()
    def wrapper(*args, **kwargs):
        user_id = get_jwt_identity()
        user = current_app.db.users.find_one({"_id": ObjectId(user_id)}, {"role": 1})
        if not user or user.get("role") != "admin":
            return jsonify({"error": "Admin access required"}), 403
        return fn(*args, **kwargs)
    return wrapper


@admin_bp.route("/stats", methods=["GET"])
@admin_required
def platform_stats():
    """Aggregate platform-wide statistics."""
    db = current_app.db

    total_users = db.users.count_documents({})
    total_campaigns = db.campaigns.count_documents({})
    active_campaigns = db.campaigns.count_documents({"status": "active"})
    total_donations = db.donations.count_documents({})

    # Sum all raised amounts
    pipeline = [{"$group": {"_id": None, "total_eth": {"$sum": "$raised_amount"}}}]
    result = list(db.campaigns.aggregate(pipeline))
    total_eth_raised = round(result[0]["total_eth"], 6) if result else 0.0

    # Recent signups (last 7 days)
    from datetime import timedelta
    week_ago = datetime.utcnow() - timedelta(days=7)
    new_users = db.users.count_documents({"created_at": {"$gte": week_ago}})

    return jsonify({
        "total_users": total_users,
        "new_users_7d": new_users,
        "total_campaigns": total_campaigns,
        "active_campaigns": active_campaigns,
        "total_donations": total_donations,
        "total_eth_raised": total_eth_raised
    }), 200


@admin_bp.route("/users", methods=["GET"])
@admin_required
def list_users():
    """List all users (paginated)."""
    db = current_app.db
    page = max(int(request.args.get("page", 1)), 1)
    per_page = int(request.args.get("per_page", 20))
    skip = (page - 1) * per_page

    users = list(db.users.find({}, {"password_hash": 0}).sort("created_at", -1).skip(skip).limit(per_page))
    total = db.users.count_documents({})

    def serialize(u):
        return {
            "id": str(u["_id"]),
            "name": u["name"],
            "email": u["email"],
            "role": u.get("role", "user"),
            "wallet_address": u.get("wallet_address"),
            "is_active": u.get("is_active", True),
            "created_at": u["created_at"].isoformat()
        }

    return jsonify({"users": [serialize(u) for u in users], "total": total}), 200


@admin_bp.route("/users/<user_id>", methods=["PUT"])
@admin_required
def update_user(user_id):
    """Suspend or reactivate a user account."""
    data = request.get_json()
    db = current_app.db

    allowed = ["is_active", "role"]
    updates = {k: data[k] for k in allowed if k in data}
    if not updates:
        return jsonify({"error": "No valid fields to update"}), 400

    updates["updated_at"] = datetime.utcnow()
    db.users.update_one({"_id": ObjectId(user_id)}, {"$set": updates})
    return jsonify({"message": "User updated"}), 200


@admin_bp.route("/campaigns", methods=["GET"])
@admin_required
def list_all_campaigns():
    """List all campaigns regardless of status."""
    db = current_app.db
    page = max(int(request.args.get("page", 1)), 1)
    per_page = int(request.args.get("per_page", 20))
    skip = (page - 1) * per_page

    campaigns = list(db.campaigns.find({}).sort("created_at", -1).skip(skip).limit(per_page))
    total = db.campaigns.count_documents({})

    def serialize(c):
        return {
            "id": str(c["_id"]),
            "title": c["title"],
            "category": c["category"],
            "status": c.get("status", "active"),
            "goal_amount": c["goal_amount"],
            "raised_amount": c.get("raised_amount", 0.0),
            "donor_count": c.get("donor_count", 0),
            "creator_id": str(c["creator_id"]),
            "created_at": c["created_at"].isoformat()
        }

    return jsonify({"campaigns": [serialize(c) for c in campaigns], "total": total}), 200


@admin_bp.route("/campaigns/<campaign_id>", methods=["PUT"])
@admin_required
def update_campaign_status(campaign_id):
    """Change a campaign's status (active/paused/completed/removed)."""
    data = request.get_json()
    status = data.get("status")
    valid_statuses = ["active", "paused", "completed", "removed"]

    if status not in valid_statuses:
        return jsonify({"error": f"Status must be one of {valid_statuses}"}), 400

    current_app.db.campaigns.update_one(
        {"_id": ObjectId(campaign_id)},
        {"$set": {"status": status, "updated_at": datetime.utcnow()}}
    )
    return jsonify({"message": f"Campaign status set to '{status}'"}), 200
