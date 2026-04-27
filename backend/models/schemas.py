"""
models/schemas.py — MongoDB schema definitions and validation helpers
Uses PyMongo with manual schema enforcement (no ODM overhead)
"""

from datetime import datetime
from bson import ObjectId
import bcrypt


# ─── User Schema ───────────────────────────────────────────────────────────────

def create_user(name: str, email: str, password: str, wallet_address: str = None) -> dict:
    """
    User document schema.
    Password is hashed with bcrypt before storage.
    """
    hashed = bcrypt.hashpw(password.encode("utf-8"), bcrypt.gensalt())
    return {
        "_id": ObjectId(),
        "name": name,
        "email": email.lower().strip(),
        "password_hash": hashed,
        "wallet_address": wallet_address,          # Ethereum address (optional at register)
        "role": "user",                            # "user" | "admin"
        "interests": [],                           # Tags for ML recommendations
        "donated_campaigns": [],                   # List of campaign IDs donated to
        "created_campaigns": [],                   # List of campaign IDs created
        "avatar_url": None,
        "created_at": datetime.utcnow(),
        "updated_at": datetime.utcnow(),
        "is_active": True
    }


def verify_password(plain: str, hashed: bytes) -> bool:
    return bcrypt.checkpw(plain.encode("utf-8"), hashed)


# ─── Campaign Schema ────────────────────────────────────────────────────────────

def create_campaign(
    title: str,
    description: str,
    goal_amount: float,           # In ETH
    category: str,
    tags: list,
    creator_id: str,
    creator_wallet: str,
    image_url: str = None,
    deadline: datetime = None
) -> dict:
    """
    Campaign document schema.
    goal_amount and raised_amount stored in ETH (float).
    """
    return {
        "_id": ObjectId(),
        "title": title,
        "description": description,
        "goal_amount": float(goal_amount),         # ETH
        "raised_amount": 0.0,                      # ETH — updated on each donation
        "category": category,                      # "education" | "health" | "tech" | etc.
        "tags": tags,                              # e.g. ["open-source", "india"]
        "creator_id": ObjectId(creator_id),
        "creator_wallet": creator_wallet,          # For smart contract registration
        "image_url": image_url,
        "deadline": deadline,
        "status": "active",                        # "active" | "completed" | "paused"
        "donor_count": 0,
        "transaction_hashes": [],                  # Ethereum tx hashes
        "contract_registered": False,              # True after smart contract call
        "average_rating": 0.0,
        "review_count": 0,
        "created_at": datetime.utcnow(),
        "updated_at": datetime.utcnow()
    }


# ─── Donation Schema ─────────────────────────────────────────────────────────

def create_donation(
    campaign_id: str,
    donor_id: str,
    donor_wallet: str,
    amount_eth: float,
    tx_hash: str,
    block_number: int = None
) -> dict:
    """
    Donation document — mirrors on-chain data but stored off-chain for speed.
    """
    return {
        "_id": ObjectId(),
        "campaign_id": ObjectId(campaign_id),
        "donor_id": ObjectId(donor_id),
        "donor_wallet": donor_wallet,
        "amount_eth": float(amount_eth),
        "tx_hash": tx_hash,                        # Ethereum transaction hash
        "block_number": block_number,
        "status": "confirmed",                     # "pending" | "confirmed" | "failed"
        "created_at": datetime.utcnow()
    }


# ─── Review Schema ───────────────────────────────────────────────────────────

def create_review(
    campaign_id: str,
    reviewer_id: str,
    rating: int,                                   # 1–5 stars
    comment: str
) -> dict:
    if not 1 <= rating <= 5:
        raise ValueError("Rating must be between 1 and 5")
    return {
        "_id": ObjectId(),
        "campaign_id": ObjectId(campaign_id),
        "reviewer_id": ObjectId(reviewer_id),
        "rating": rating,
        "comment": comment.strip(),
        "helpful_votes": 0,
        "created_at": datetime.utcnow()
    }


# ─── MongoDB Indexes (run once at startup) ───────────────────────────────────

def create_indexes(db):
    """Create necessary indexes for performance."""
    db.users.create_index("email", unique=True)
    db.users.create_index("wallet_address", sparse=True)
    db.campaigns.create_index("creator_id")
    db.campaigns.create_index("category")
    db.campaigns.create_index("tags")
    db.campaigns.create_index("status")
    db.campaigns.create_index([("title", "text"), ("description", "text"), ("tags", "text")])
    db.donations.create_index("campaign_id")
    db.donations.create_index("donor_id")
    db.donations.create_index("tx_hash", unique=True, sparse=True)
    db.reviews.create_index([("campaign_id", 1), ("reviewer_id", 1)], unique=True)
    print("✅ MongoDB indexes created")
