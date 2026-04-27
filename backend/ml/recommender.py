"""
ml/recommender.py — Content-based campaign recommendation engine

Algorithm:
  1. Vectorize campaign text (title + description + tags + category) using TF-IDF
  2. Build a user profile vector from campaigns they've donated to or created
  3. Compute cosine similarity between user profile and all active campaigns
  4. Return top-N campaigns the user hasn't interacted with yet

No dummy data — works entirely from live MongoDB content.
"""

import numpy as np
from sklearn.feature_extraction.text import TfidfVectorizer
from sklearn.metrics.pairwise import cosine_similarity
from bson import ObjectId


def _build_campaign_corpus(campaigns: list) -> list[str]:
    """
    Combine each campaign's text fields into a single string for vectorization.
    """
    docs = []
    for c in campaigns:
        parts = [
            c.get("title", ""),
            c.get("description", ""),
            c.get("category", ""),
            " ".join(c.get("tags", []))
        ]
        docs.append(" ".join(parts).lower().strip())
    return docs


def get_recommendations(db, user_id: str, top_n: int = 6) -> list:
    """
    Return top_n recommended campaigns for a user.

    Steps:
    - Fetch all active campaigns
    - Build TF-IDF matrix
    - Build user profile from: donated campaigns + created campaigns + stated interests
    - Score each unseen campaign by cosine similarity to user profile
    - Return top_n highest-scoring campaigns
    """

    # ── 1. Fetch all active campaigns ─────────────────────────────────────────
    all_campaigns = list(db.campaigns.find({"status": "active"}))
    if not all_campaigns:
        return []

    # ── 2. Fetch user's interaction history ───────────────────────────────────
    user = db.users.find_one({"_id": ObjectId(user_id)})
    if not user:
        return []

    interacted_ids = set(
        str(cid) for cid in
        user.get("donated_campaigns", []) + user.get("created_campaigns", [])
    )
    user_interests = user.get("interests", [])  # e.g. ["education", "health"]

    # ── 3. Build corpus and TF-IDF matrix ─────────────────────────────────────
    campaign_ids = [str(c["_id"]) for c in all_campaigns]
    corpus = _build_campaign_corpus(all_campaigns)

    if not any(corpus):
        return []

    vectorizer = TfidfVectorizer(stop_words="english", max_features=500)
    tfidf_matrix = vectorizer.fit_transform(corpus)  # shape: (n_campaigns, n_features)

    # ── 4. Build user profile vector ──────────────────────────────────────────
    # Profile = mean of TF-IDF vectors for campaigns user has interacted with
    # Augmented by user's stated interest keywords

    profile_indices = [
        i for i, cid in enumerate(campaign_ids)
        if cid in interacted_ids
    ]

    if profile_indices:
        # Average over interacted campaigns
        profile_vector = tfidf_matrix[profile_indices].mean(axis=0)
        profile_vector = np.asarray(profile_vector)  # (1, n_features)
    elif user_interests:
        # Cold start: user has interests but no donation history
        # Build profile from interest keywords directly
        interest_text = " ".join(user_interests)
        profile_vector = vectorizer.transform([interest_text]).toarray()
    else:
        # Complete cold start: return top campaigns by donor count
        unseen = [c for c in all_campaigns if str(c["_id"]) not in interacted_ids]
        unseen.sort(key=lambda c: c.get("donor_count", 0), reverse=True)
        return _serialize_campaigns(unseen[:top_n])

    # ── 5. Compute cosine similarities ────────────────────────────────────────
    similarities = cosine_similarity(profile_vector, tfidf_matrix).flatten()

    # ── 6. Rank unseen campaigns ───────────────────────────────────────────────
    scored = [
        (all_campaigns[i], float(similarities[i]))
        for i in range(len(all_campaigns))
        if campaign_ids[i] not in interacted_ids
    ]
    scored.sort(key=lambda x: x[1], reverse=True)

    return _serialize_campaigns([c for c, _ in scored[:top_n]])


def _serialize_campaigns(campaigns: list) -> list:
    return [
        {
            "id": str(c["_id"]),
            "title": c["title"],
            "description": c.get("description", "")[:200],
            "category": c.get("category", ""),
            "tags": c.get("tags", []),
            "goal_amount": c.get("goal_amount", 0),
            "raised_amount": c.get("raised_amount", 0.0),
            "progress_percent": round(
                (c.get("raised_amount", 0) / c["goal_amount"]) * 100, 1
            ) if c.get("goal_amount", 0) > 0 else 0,
            "image_url": c.get("image_url"),
            "donor_count": c.get("donor_count", 0),
            "average_rating": c.get("average_rating", 0.0)
        }
        for c in campaigns
    ]
