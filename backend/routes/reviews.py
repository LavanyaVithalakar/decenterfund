"""
routes/reviews.py — Campaign rating & review endpoints
POST /api/reviews                  — submit a review (auth required)
GET  /api/reviews/campaign/<id>    — get all reviews for a campaign
DELETE /api/reviews/<id>           — delete own review
"""

from flask import Blueprint, request, jsonify, current_app
from flask_jwt_extended import jwt_required, get_jwt_identity
from models.schemas import create_review
from bson import ObjectId
from datetime import datetime

reviews_bp = Blueprint("reviews", __name__)


def serialize_review(r, reviewer_name=None):
    return {
        "id": str(r["_id"]),
        "campaign_id": str(r["campaign_id"]),
        "reviewer_id": str(r["reviewer_id"]),
        "reviewer_name": reviewer_name or "Anonymous",
        "rating": r["rating"],
        "comment": r["comment"],
        "helpful_votes": r.get("helpful_votes", 0),
        "created_at": r["created_at"].isoformat()
    }


def _recalculate_campaign_rating(db, campaign_id):
    """Recompute and persist the campaign's average rating."""
    pipeline = [
        {"$match": {"campaign_id": ObjectId(campaign_id)}},
        {"$group": {"_id": None, "avg": {"$avg": "$rating"}, "count": {"$sum": 1}}}
    ]
    result = list(db.reviews.aggregate(pipeline))
    if result:
        avg = round(result[0]["avg"], 2)
        count = result[0]["count"]
    else:
        avg, count = 0.0, 0

    db.campaigns.update_one(
        {"_id": ObjectId(campaign_id)},
        {"$set": {"average_rating": avg, "review_count": count, "updated_at": datetime.utcnow()}}
    )


@reviews_bp.route("", methods=["POST"])
@jwt_required()
def submit_review():
    """Submit a rating + review for a campaign. One review per user per campaign."""
    user_id = get_jwt_identity()
    data = request.get_json()
    db = current_app.db

    required = ["campaign_id", "rating", "comment"]
    for f in required:
        if data.get(f) is None:
            return jsonify({"error": f"'{f}' is required"}), 400

    # Check campaign exists
    campaign = db.campaigns.find_one({"_id": ObjectId(data["campaign_id"])})
    if not campaign:
        return jsonify({"error": "Campaign not found"}), 404

    # Check duplicate review
    existing = db.reviews.find_one({
        "campaign_id": ObjectId(data["campaign_id"]),
        "reviewer_id": ObjectId(user_id)
    })
    if existing:
        return jsonify({"error": "You have already reviewed this campaign"}), 409

    try:
        review = create_review(
            campaign_id=data["campaign_id"],
            reviewer_id=user_id,
            rating=int(data["rating"]),
            comment=data["comment"]
        )
    except ValueError as e:
        return jsonify({"error": str(e)}), 400

    db.reviews.insert_one(review)
    _recalculate_campaign_rating(db, data["campaign_id"])

    user = db.users.find_one({"_id": ObjectId(user_id)}, {"name": 1})
    return jsonify({"review": serialize_review(review, user["name"]), "message": "Review submitted"}), 201


@reviews_bp.route("/campaign/<campaign_id>", methods=["GET"])
def get_campaign_reviews(campaign_id):
    """Get all reviews for a campaign with reviewer names."""
    db = current_app.db
    reviews = list(db.reviews.find({"campaign_id": ObjectId(campaign_id)}).sort("created_at", -1))

    # Batch-fetch reviewer names
    reviewer_ids = [r["reviewer_id"] for r in reviews]
    users = {u["_id"]: u["name"] for u in db.users.find({"_id": {"$in": reviewer_ids}}, {"name": 1})}

    return jsonify({
        "reviews": [serialize_review(r, users.get(r["reviewer_id"])) for r in reviews]
    }), 200


@reviews_bp.route("/<review_id>", methods=["DELETE"])
@jwt_required()
def delete_review(review_id):
    """Delete a review — only by the author."""
    user_id = get_jwt_identity()
    db = current_app.db

    review = db.reviews.find_one({"_id": ObjectId(review_id)})
    if not review:
        return jsonify({"error": "Review not found"}), 404
    if str(review["reviewer_id"]) != user_id:
        return jsonify({"error": "Unauthorized"}), 403

    campaign_id = str(review["campaign_id"])
    db.reviews.delete_one({"_id": ObjectId(review_id)})
    _recalculate_campaign_rating(db, campaign_id)

    return jsonify({"message": "Review deleted"}), 200
