from pydantic import BaseModel
from .knowledge_base import get_biological_insights, get_target_ingredients


class SkinMetric(BaseModel):
    key: str
    label: str
    score: int
    level: str


class QuizAnswers(BaseModel):
    tightness: str
    oiliness: str
    acneFreq: str
    sensitivity: str
    irritation: str


def generate_skin_profile(metrics: list[SkinMetric], answers: QuizAnswers) -> dict:
    m_map = {m.key: m.score for m in metrics}

    dry_pts, oily_pts = 0.0, 0.0
    if answers.tightness == "always":
        dry_pts += 3.0
    elif answers.tightness == "sometimes":
        dry_pts += 1.5

    if answers.oiliness == "allover":
        oily_pts += 3.0
    elif answers.oiliness == "tzone":
        oily_pts += 1.5
        dry_pts += 1.0
    else:
        oily_pts -= 0.5

    if m_map.get("Oiliness", 0) >= 60:
        oily_pts += 1.0
    elif m_map.get("Oiliness", 0) <= 25:
        dry_pts += 0.5

    skin_type = "Normal"
    if answers.oiliness == "tzone" and (answers.tightness != "never" or dry_pts >= 1):
        skin_type = "Combination"
    elif dry_pts >= 2.5 and oily_pts >= 2:
        skin_type = "Combination"
    elif dry_pts >= 2:
        skin_type = "Dry"
    elif oily_pts >= 2:
        skin_type = "Oily"

    sens_score = 0.0
    if answers.sensitivity == "high":
        sens_score += 3.0
    elif answers.sensitivity == "moderate":
        sens_score += 1.5
    if answers.irritation == "frequently":
        sens_score += 2.5
    elif answers.irritation == "occasionally":
        sens_score += 1.0
    if m_map.get("Redness", 0) >= 60:
        sens_score += 1.0

    sensitivity = "High" if sens_score >= 4 else "Moderate" if sens_score >= 2 else "Low"

    concern_scores = {
        "Acne": m_map.get("Acne", 0) + (35 if answers.acneFreq == "frequently" else 15 if answers.acneFreq == "occasionally" else -10),
        "Pigmentation": m_map.get("Pigmentation", 0),
        "Dark Spots": m_map.get("Dark Spots", 0),
        "Visible Pores": m_map.get("Visible Pores", 0) + (10 if skin_type == "Oily" else 0),
        "Redness": m_map.get("Redness", 0) + (15 if sensitivity == "High" else 0),
        "Under-Eye Darkness": m_map.get("Under-Eye Darkness", 0),
        "Dryness": 75 if skin_type == "Dry" else 60 if answers.tightness == "always" else 15,
    }

    concerns = [
        name for name, score in sorted(concern_scores.items(), key=lambda x: x[1], reverse=True)
        if score >= 38
    ][:4]
    if not concerns:
        concerns = ["Daily Maintenance"]

    # Fetch biological reasoning & ingredients from CSV knowledge base
    biological_insights = get_biological_insights(concerns, skin_type, sensitivity)
    csv_ingredients = get_target_ingredients(biological_insights, sensitivity)

    if not csv_ingredients:
        csv_ingredients = ["Niacinamide", "Hyaluronic acid", "Sunscreen"]

    return {
        "skin_type": skin_type,
        "sensitivity": sensitivity,
        "concerns": concerns,
        "recommended_actives": csv_ingredients[:8],
        "biological_insights": biological_insights,
    }