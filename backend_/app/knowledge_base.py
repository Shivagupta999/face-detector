import csv
from pathlib import Path

CSV_PATH = Path(__file__).parent / "skin_concerns_biological_database.csv"

# Map app concern labels & skin types to CSV skin_concern_id
CONCERN_TO_CSV_ID = {
    "Acne": "SC001",
    "Dark Spots": "SC002",          # Post-inflammatory hyperpigmentation (PIH)
    "Pigmentation": "SC003",        # Uneven pigmentation
    "Dryness": "SC004",             # Dry skin
    "Barrier Impairment": "SC005",  # Skin barrier impairment
    "Oiliness": "SC006",            # Excess sebum / oily skin
    "Redness": "SC007",             # Redness
    "Photoaging": "SC008",          # Photoaging
    "Visible Pores": "SC009",       # Uneven skin texture
    "Under-Eye Darkness": "SC010",  # Under-eye darkness
}


SIMPLE_EXPLANATIONS = {
    "SC001": {
        "cause": "Pores get clogged with excess oil and dead skin cells, which can lead to swelling and breakouts.",
        "help": "Use gentle pore-clearing ingredients, keep oil balanced, and avoid harsh scrubbing.",
    },
    "SC002": {
        "cause": "After a pimple or irritation heals, the skin sometimes leaves behind extra pigment as a dark mark.",
        "help": "Use gentle tone-evening ingredients and daily sunscreen so dark marks fade faster and don't darken.",
    },
    "SC003": {
        "cause": "Some areas of your skin produce more pigment than others, often triggered by sun exposure or past irritation.",
        "help": "Protect your skin with daily sunscreen and use tone-evening ingredients to gradually even out uneven areas.",
    },
    "SC004": {
        "cause": "Your skin isn't holding onto enough moisture, which can make it feel tight, rough, or flaky.",
        "help": "Layer hydrating ingredients and a nourishing moisturizer to lock water in and soften your skin.",
    },
    "SC005": {
        "cause": "Your skin's natural protective outer layer is weakened, letting moisture escape and making it easier for irritants to get in.",
        "help": "Focus on gentle, fragrance-free care with barrier-repairing moisturizers to calm and strengthen your skin.",
    },
    "SC006": {
        "cause": "Your oil glands are producing extra oil, which can leave your skin looking shiny and feeling congested.",
        "help": "Use lightweight, oil-balancing care and gentle cleansing without stripping your skin dry.",
    },
    "SC007": {
        "cause": "Your skin is reacting with extra blood flow or mild inflammation, often from sensitivity, weather, or harsh products.",
        "help": "Keep your routine simple and soothing, and avoid strong fragrances or abrasive scrubs.",
    },
    "SC008": {
        "cause": "Everyday sun exposure over time breaks down skin firmness and can cause fine lines and uneven tone.",
        "help": "Wear broad-spectrum sunscreen every morning and use supportive, skin-renewing ingredients.",
    },
    "SC009": {
        "cause": "Buildup of dead skin cells and oil can make pores look larger and skin feel less smooth.",
        "help": "Gently smooth skin texture with mild exfoliating or pore-refining ingredients and steady hydration.",
    },
    "SC010": {
        "cause": "The skin under your eyes is naturally thin, so tiredness, shadowing, or extra pigment can make it look darker.",
        "help": "Keep the under-eye area well-hydrated, get enough rest, and protect it from the sun.",
    },
}


def load_biological_db() -> dict[str, dict]:
    db = {}
    if not CSV_PATH.exists():
        return db

    with open(CSV_PATH, mode="r", encoding="utf-8-sig", newline="") as f:
        reader = csv.DictReader(f)
        for row in reader:
            cid = row["skin_concern_id"].strip()
            ingredients = [
                ing.strip()
                for ing in row.get("ingredient_candidates", "").split(";")
                if ing.strip()
            ]
            simple = SIMPLE_EXPLANATIONS.get(cid, {})
            db[cid] = {
                "id": cid,
                "skin_concern": row.get("skin_concern", "").strip(),
                "visible_indicators": row.get("visible_indicators", "").strip(),
                "biological_cause": row.get("biological_cause", "").strip(),
                "cellular_involvement": row.get("cellular_involvement", "").strip(),
                "molecular_pathways": row.get("molecular_pathways_or_mediators", "").strip(),
                "biological_target": row.get("biological_target", "").strip(),
                "simple_cause": simple.get("cause", row.get("biological_cause", "").strip()),
                "simple_help": simple.get("help", row.get("biological_target", "").strip()),
                "ingredient_candidates": ingredients,
                "reference_notes": row.get("reference_notes", "").strip(),
            }
    return db


BIOLOGICAL_DB = load_biological_db()


def get_biological_insights(concerns: list[str], skin_type: str, sensitivity: str) -> list[dict]:
    ids_to_fetch = []

    for c in concerns:
        cid = CONCERN_TO_CSV_ID.get(c)
        if cid and cid not in ids_to_fetch:
            ids_to_fetch.append(cid)

    # Also include barrier/sebum biology based on skin type & sensitivity
    if sensitivity in ("Moderate", "High") and "SC005" not in ids_to_fetch:
        ids_to_fetch.append("SC005")
    if skin_type == "Oily" and "SC006" not in ids_to_fetch:
        ids_to_fetch.append("SC006")
    if skin_type == "Dry" and "SC004" not in ids_to_fetch:
        ids_to_fetch.append("SC004")

    return [BIOLOGICAL_DB[cid] for cid in ids_to_fetch if cid in BIOLOGICAL_DB]


def get_target_ingredients(insights: list[dict], sensitivity: str) -> list[str]:
    candidates = []
    for item in insights:
        for ing in item.get("ingredient_candidates", []):
            # Avoid harsh exfoliants/retinoids automatically if sensitivity is High
            lower = ing.lower()
            if sensitivity == "High" and any(h in lower for h in ["retinoid", "glycolic", "salicylic"]):
                continue
            if ing not in candidates:
                candidates.append(ing)
    return candidates