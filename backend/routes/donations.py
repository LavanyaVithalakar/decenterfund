"""
routes/donations.py — Donation recording endpoints
POST /api/donations          — record donation after blockchain tx
GET  /api/donations/campaign/<id>  — get donations for a campaign
GET  /api/donations/user/me  — get current user's donations
"""

from flask import Blueprint, request, jsonify, current_app
from flask_jwt_extended import jwt_required, get_jwt_identity
from models.schemas import create_donation
from bson import ObjectId
from datetime import datetime

donations_bp = Blueprint("donations", __name__)


def serialize_donation(d):
    return {
        "id": str(d["_id"]),
        "campaign_id": str(d["campaign_id"]),
        "donor_id": str(d["donor_id"]),
        "donor_wallet": d["donor_wallet"],
        "amount_eth": d["amount_eth"],
        "tx_hash": d["tx_hash"],
        "block_number": d.get("block_number"),
        "status": d.get("status", "confirmed"),
        "created_at": d["created_at"].isoformat()
    }


@donations_bp.route("", methods=["POST"])
@jwt_required()
def record_donation():
    """
    Record a donation in MongoDB after the blockchain transaction is confirmed.
    Frontend calls this AFTER MetaMask tx is mined.
    """
    user_id = get_jwt_identity()
    data = request.get_json()
    db = current_app.db

    required = ["campaign_id", "donor_wallet", "amount_eth", "tx_hash"]
    for f in required:
        if not data.get(f):
            return jsonify({"error": f"'{f}' required"}), 400

    # Prevent duplicate tx recording
    if db.donations.find_one({"tx_hash": data["tx_hash"]}):
        return jsonify({"error": "Transaction already recorded"}), 409

    campaign = db.campaigns.find_one({"_id": ObjectId(data["campaign_id"])})
    if not campaign:
        return jsonify({"error": "Campaign not found"}), 404

    donation = create_donation(
        campaign_id=data["campaign_id"],
        donor_id=user_id,
        donor_wallet=data["donor_wallet"],
        amount_eth=float(data["amount_eth"]),
        tx_hash=data["tx_hash"],
        block_number=data.get("block_number")
    )
    db.donations.insert_one(donation)

    # Update campaign raised amount and donor count
    db.campaigns.update_one(
        {"_id": ObjectId(data["campaign_id"])},
        {
            "$inc": {"raised_amount": float(data["amount_eth"]), "donor_count": 1},
            "$push": {"transaction_hashes": data["tx_hash"]},
            "$set": {"updated_at": datetime.utcnow()}
        }
    )

    # Track on user's donated list
    db.users.update_one(
        {"_id": ObjectId(user_id)},
        {"$addToSet": {"donated_campaigns": ObjectId(data["campaign_id"])}}
    )

    return jsonify({"donation": serialize_donation(donation), "message": "Donation recorded"}), 201


@donations_bp.route("/campaign/<campaign_id>", methods=["GET"])
def campaign_donations(campaign_id):
    """Get all donations for a campaign (public)."""
    db = current_app.db
    donations = list(
        db.donations.find({"campaign_id": ObjectId(campaign_id)})
                    .sort("created_at", -1)
                    .limit(50)
    )
    return jsonify({"donations": [serialize_donation(d) for d in donations]}), 200


@donations_bp.route("/user/me", methods=["GET"])
@jwt_required()
def my_donations():
    """Get donation history for current user."""
    user_id = get_jwt_identity()
    db = current_app.db
    donations = list(
        db.donations.find({"donor_id": ObjectId(user_id)}).sort("created_at", -1)
    )
    return jsonify({"donations": [serialize_donation(d) for d in donations]}), 200
