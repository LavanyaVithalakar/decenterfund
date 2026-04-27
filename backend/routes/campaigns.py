"""
routes/campaigns.py — Campaign CRUD endpoints
GET    /api/campaigns             — list all (paginated, filterable)
POST   /api/campaigns             — create campaign
GET    /api/campaigns/<id>        — get single campaign
PUT    /api/campaigns/<id>        — update campaign
DELETE /api/campaigns/<id>        — delete campaign
GET    /api/campaigns/my          — campaigns by current user
GET    /api/campaigns/categories  — list unique categories
"""

from flask import Blueprint, request, jsonify, current_app
from flask_jwt_extended import jwt_required, get_jwt_identity, verify_jwt_in_request
from models.schemas import create_campaign
from bson import ObjectId
from datetime import datetime, timedelta

campaigns_bp = Blueprint("campaigns", __name__)


def serialize_campaign(c: dict, include_creator=False) -> dict:
    out = {
        "id": str(c["_id"]),
        "title": c["title"],
        "description": c["description"],
        "goal_amount": c["goal_amount"],
        "raised_amount": c.get("raised_amount", 0.0),
        "progress_percent": round((c.get("raised_amount", 0) / c["goal_amount"]) * 100, 1)
                            if c["goal_amount"] > 0 else 0,
        "category": c["category"],
        "tags": c.get("tags", []),
        "creator_id": str(c["creator_id"]),
        "creator_wallet": c.get("creator_wallet"),
        "image_url": c.get("image_url"),
        "deadline": c["deadline"].isoformat() if c.get("deadline") else None,
        "status": c.get("status", "active"),
        "donor_count": c.get("donor_count", 0),
        "average_rating": c.get("average_rating", 0.0),
        "review_count": c.get("review_count", 0),
        "contract_registered": c.get("contract_registered", False),
        "created_at": c["created_at"].isoformat()
    }
    return out


@campaigns_bp.route("", methods=["GET"])
def list_campaigns():
    """List campaigns with optional filters: category, status, search, page."""
    db = current_app.db
    query = {}

    # Filters
    if cat := request.args.get("category"):
        query["category"] = cat
    if status := request.args.get("status"):
        query["status"] = status
    else:
        query["status"] = "active"
    if search := request.args.get("search"):
        query["$text"] = {"$search": search}

    # Pagination
    page = max(int(request.args.get("page", 1)), 1)
    per_page = int(request.args.get("per_page", 12))
    skip = (page - 1) * per_page

    total = db.campaigns.count_documents(query)
    campaigns = list(db.campaigns.find(query).sort("created_at", -1).skip(skip).limit(per_page))

    return jsonify({
        "campaigns": [serialize_campaign(c) for c in campaigns],
        "total": total,
        "page": page,
        "per_page": per_page,
        "pages": (total + per_page - 1) // per_page
    }), 200


@campaigns_bp.route("", methods=["POST"])
@jwt_required()
def create_campaign_route():
    """Create a new fundraising campaign."""
    user_id = get_jwt_identity()
    data = request.get_json()
    db = current_app.db

    # Validate
    required = ["title", "description", "goal_amount", "category"]
    for f in required:
        if not data.get(f):
            return jsonify({"error": f"'{f}' is required"}), 400

    # Get creator wallet from user doc
    user = db.users.find_one({"_id": ObjectId(user_id)})
    creator_wallet = data.get("creator_wallet") or user.get("wallet_address", "")

    # Parse deadline (optional, default 30 days)
    deadline = None
    if data.get("deadline"):
        try:
            deadline = datetime.fromisoformat(data["deadline"])
        except ValueError:
            deadline = datetime.utcnow() + timedelta(days=30)
    else:
        deadline = datetime.utcnow() + timedelta(days=30)

    campaign = create_campaign(
        title=data["title"],
        description=data["description"],
        goal_amount=float(data["goal_amount"]),
        category=data["category"],
        tags=data.get("tags", []),
        creator_id=user_id,
        creator_wallet=creator_wallet,
        image_url=data.get("image_url"),
        deadline=deadline
    )

    db.campaigns.insert_one(campaign)

    # Link campaign to user
    db.users.update_one(
        {"_id": ObjectId(user_id)},
        {"$push": {"created_campaigns": campaign["_id"]}}
    )

    return jsonify({"campaign": serialize_campaign(campaign), "message": "Campaign created"}), 201


@campaigns_bp.route("/<campaign_id>", methods=["GET"])
def get_campaign(campaign_id):
    """Get a single campaign by ID."""
    db = current_app.db
    try:
        c = db.campaigns.find_one({"_id": ObjectId(campaign_id)})
    except Exception:
        return jsonify({"error": "Invalid campaign ID"}), 400

    if not c:
        return jsonify({"error": "Campaign not found"}), 404

    # Get creator name
    creator = db.users.find_one({"_id": c["creator_id"]}, {"name": 1, "email": 1})
    result = serialize_campaign(c)
    result["creator_name"] = creator["name"] if creator else "Unknown"

    return jsonify({"campaign": result}), 200


@campaigns_bp.route("/<campaign_id>", methods=["PUT"])
@jwt_required()
def update_campaign(campaign_id):
    """Update campaign (only by creator)."""
    user_id = get_jwt_identity()
    db = current_app.db
    c = db.campaigns.find_one({"_id": ObjectId(campaign_id)})
    if not c:
        return jsonify({"error": "Not found"}), 404
    if str(c["creator_id"]) != user_id:
        return jsonify({"error": "Unauthorized"}), 403

    data = request.get_json()
    allowed = ["title", "description", "image_url", "tags", "status"]
    updates = {k: data[k] for k in allowed if k in data}
    updates["updated_at"] = datetime.utcnow()

    db.campaigns.update_one({"_id": ObjectId(campaign_id)}, {"$set": updates})
    updated = db.campaigns.find_one({"_id": ObjectId(campaign_id)})
    return jsonify({"campaign": serialize_campaign(updated)}), 200


@campaigns_bp.route("/my/campaigns", methods=["GET"])
@jwt_required()
def my_campaigns():
    """Get campaigns created by the current user."""
    user_id = get_jwt_identity()
    db = current_app.db
    campaigns = list(db.campaigns.find({"creator_id": ObjectId(user_id)}).sort("created_at", -1))
    return jsonify({"campaigns": [serialize_campaign(c) for c in campaigns]}), 200


@campaigns_bp.route("/meta/categories", methods=["GET"])
def list_categories():
    """Get all unique campaign categories."""
    db = current_app.db
    categories = db.campaigns.distinct("category")
    return jsonify({"categories": sorted(categories)}), 200


@campaigns_bp.route("/<campaign_id>/mark-registered", methods=["POST"])
@jwt_required()
def mark_registered(campaign_id):
    """Mark campaign as registered on blockchain."""
    db = current_app.db
    db.campaigns.update_one(
        {"_id": ObjectId(campaign_id)},
        {"$set": {"contract_registered": True, "updated_at": datetime.utcnow()}}
    )
    return jsonify({"message": "Campaign marked as blockchain-registered"}), 200
