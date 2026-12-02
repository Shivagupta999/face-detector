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
    pregnancy: str = "no"
    sunExposure: str = "moderate"
    budget: str = "mid"
    climate: str = "temperate"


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
        sens_score += 1.5
    if answers.tightness == "always":
        sens_score += 1.0
    elif answers.tightness == "sometimes":
        sens_score += 0.5
    if m_map.get("Redness", 0) >= 60:
        sens_score += 1.0

    sensitivity = "High" if sens_score >= 4 else "Moderate" if sens_score >= 2 else "Low"

    decision_notes = []
    if m_map.get("Oiliness", 0) >= 60 and answers.oiliness not in ("allover", "tzone"):
        decision_notes.append(
            "Your photo showed high surface shine, but you reported that your skin stays matte — we weighted your self-report."
        )
    elif m_map.get("Oiliness", 0) >= 60:
        decision_notes.append("Both your photo shine and your answers point to higher oil production.")
    if answers.irritation in ("occasionally", "frequently") or answers.tightness in ("sometimes", "always"):
        decision_notes.append(
            f"Your reported tightness and reactivity contributed to a {sensitivity.lower()} sensitivity rating."
        )
    if not decision_notes:
        decision_notes.append("Combined your photo's visual signals with your daily skin feel answers.")
    how_we_decided = " ".join(decision_notes)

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
    # 4.5: Only show PIH (SC002) when acne signal or Q3 breakout frequency supports it
    if m_map.get("Acne", 0) < 35 and answers.acneFreq == "rarely":
        biological_insights = [b for b in biological_insights if b.get("id") != "SC002"]
    raw_ingredients = get_target_ingredients(biological_insights, sensitivity)

    # Normalise, deduplicate case-insensitively, and exclude non-ingredient items like "sunscreen"
    seen_ing = set()
    csv_ingredients = []
    for ing in raw_ingredients:
        norm = ing.strip()
        lower = norm.lower()
        if not norm or lower == "sunscreen" or lower in seen_ing:
            continue
        seen_ing.add(lower)
        csv_ingredients.append(norm[0].upper() + norm[1:] if norm else norm)

    if not csv_ingredients:
        csv_ingredients = ["Niacinamide", "Hyaluronic Acid", "Ceramides"]

    # Positive highlights from image analysis (zone-linked)
    strengths = []
    if m_map.get("Acne", 100) < 35:
        strengths.append("Forehead & cheeks: low visible blemish signals in this photo")
    if m_map.get("Redness", 100) < 35:
        strengths.append("Cheeks: calm tone with low visible redness")
    if 20 <= m_map.get("Oiliness", 0) <= 50:
        strengths.append("T-zone: balanced surface oil levels")
    if m_map.get("Pigmentation", 100) < 35 and m_map.get("Dark Spots", 100) < 35:
        strengths.append("Cheeks & forehead: even-looking tone with minimal dark spots")
    if m_map.get("Visible Pores", 100) < 35:
        strengths.append("T-zone: smooth surface texture with fine pores")
    if m_map.get("Under-Eye Darkness", 100) < 35:
        strengths.append("Under-eyes: bright, well-rested appearance")
    if not strengths:
        strengths.append("Healthy overall skin foundation ready for a targeted routine")

    # Daily routine schedule based on skin profile (single source of truth)
    serum_ramp = (
        "Start 2–3 nights a week; increase if no irritation after 2 weeks"
        if sensitivity == "High"
        else "Start 3 nights a week; increase gradually if no irritation after 2 weeks"
    )
    moisturizer_step = (
        "Use a lightweight, oil-free gel moisturizer"
        if skin_type == "Oily"
        else "Apply your recommended moisturizer to lock in hydration"
    )
    morning_steps = [
        "Cleanser: Wash gently with lukewarm water to refresh your skin without stripping it.",
        "Serum: Apply a few drops of your treatment serum on slightly damp skin (every morning, or alternate mornings if sensitive).",
        f"Moisturizer: {moisturizer_step}.",
        "Sunscreen: Finish with broad-spectrum SPF 50, PA+++ or higher every morning; reapply every 2–3 hours when outdoors.",
    ]
    evening_steps = [
        "Cleanser: Remove dirt, oil, and sunscreen from the day with a gentle wash.",
        f"Serum: Apply your targeted serum ({serum_ramp}).",
        f"Moisturizer: {moisturizer_step}.",
    ]
    daily_routine = {
        "morning": morning_steps,
        "evening": evening_steps,
        "timeline": "Tone and texture changes typically show in 8–12 weeks with daily SPF 50+.",
    }

    # Diet chart tailored to analysed concerns & skin type
    diet_chart = [
        {
            "focus": "Daily Hydration",
            "foods": "8–10 glasses of water, cucumber, watermelon, coconut water",
            "why": "Keeps skin plump, supports natural moisture, and may support a healthy-looking glow.",
        }
    ]
    if "Dryness" in concerns or skin_type == "Dry":
        diet_chart.append({
            "focus": "Healthy Fats (Omega-3)",
            "foods": "Walnuts, chia seeds, flaxseeds, avocado, fatty fish (salmon)",
            "why": "Strengthens your skin's moisture barrier from within to reduce tightness and flaking.",
        })
    if "Acne" in concerns or skin_type == "Oily":
        diet_chart.append({
            "focus": "Oil & Breakout Balance",
            "foods": "Pumpkin seeds, chickpeas, green tea, oats, leafy greens (limit sugary snacks & dairy)",
            "why": "Low-sugar, zinc-rich foods help calm oil glands and reduce breakout triggers.",
        })
    if "Pigmentation" in concerns or "Dark Spots" in concerns:
        diet_chart.append({
            "focus": "Tone-Evening Antioxidants",
            "foods": "Oranges, kiwi, bell peppers, berries, tomatoes",
            "why": "Vitamin C and antioxidants may help fade dark marks and protect against sun-induced uneven tone.",
        })
    if "Redness" in concerns or sensitivity == "High":
        diet_chart.append({
            "focus": "Calming & Anti-Inflammatory",
            "foods": "Blueberries, turmeric, ginger, spinach, almonds",
            "why": "Helps soothe skin reactivity and reduce visible redness from the inside.",
        })
    if "Under-Eye Darkness" in concerns:
        diet_chart.append({
            "focus": "Under-Eye Support",
            "foods": "Spinach, lentils, beetroot, vitamin K greens, plus 7–8 hours of sleep",
            "why": "Supports healthy circulation and reduces tired-looking under-eye shadows.",
        })

    return {
        "skin_type": skin_type,
        "sensitivity": sensitivity,
        "how_we_decided": how_we_decided,
        "concerns": concerns,
        "strengths": strengths,
        "recommended_actives": csv_ingredients[:8],
        "biological_insights": biological_insights,
        "daily_routine": daily_routine,
        "diet_chart": diet_chart,
    }