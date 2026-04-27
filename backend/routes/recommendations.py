"""
routes/recommendations.py
GET /api/recommendations  — returns personalized campaigns for current user
"""

from flask import jsonify, current_app, Blueprint
from flask_jwt_extended import jwt_required, get_jwt_identity
from ml.recommender import get_recommendations

rec_bp = Blueprint("recommendations", __name__)


@rec_bp.route("", methods=["GET"])
@jwt_required()
def recommend():
    user_id = get_jwt_identity()
    try:
        campaigns = get_recommendations(current_app.db, user_id, top_n=6)
        return jsonify({"recommendations": campaigns}), 200
    except Exception as e:
        return jsonify({"error": str(e), "recommendations": []}), 500
