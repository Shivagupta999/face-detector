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
            db[cid] = {
                "id": cid,
                "skin_concern": row.get("skin_concern", "").strip(),
                "visible_indicators": row.get("visible_indicators", "").strip(),
                "biological_cause": row.get("biological_cause", "").strip(),
                "cellular_involvement": row.get("cellular_involvement", "").strip(),
                "molecular_pathways": row.get("molecular_pathways_or_mediators", "").strip(),
                "biological_target": row.get("biological_target", "").strip(),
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