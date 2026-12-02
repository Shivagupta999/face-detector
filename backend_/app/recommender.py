import csv
from pathlib import Path

PRODUCTS_CSV_PATH = Path(__file__).parent / "skincare_products.csv"


def load_products() -> list[dict]:
    products = []
    if not PRODUCTS_CSV_PATH.exists():
        return products

    with open(PRODUCTS_CSV_PATH, mode="r", encoding="utf-8-sig", newline="") as f:
        reader = csv.DictReader(f)
        for row in reader:
            if not row.get("id"):
                continue
            products.append({
                "id": row["id"].strip(),
                "brand": row["brand"].strip(),
                "category": row["category"].strip(),
                "name": row["name"].strip(),
                "actives": [x.strip() for x in row.get("actives", "").split(";") if x.strip()],
                "skin_types": [x.strip() for x in row.get("skin_types", "").split(";") if x.strip()],
                "concerns": [x.strip() for x in row.get("concerns", "").split(";") if x.strip()],
                "gentle": row.get("gentle", "true").strip().lower() == "true",
                "price": row.get("price", "").strip(),
                "desc": row.get("desc", "").strip(),
            })
    return products


def get_available_brands() -> list[str]:
    products = load_products()
    brands = sorted(list({p["brand"] for p in products}))
    return ["All"] + brands


def recommend_routine(profile: dict, brand_filter: str = "All") -> list[dict]:
    products = load_products()
    categories = ["Cleanser", "Serum", "Moisturizer", "Sunscreen"]
    routine = []
    target_actives = [a.lower() for a in profile.get("recommended_actives", [])]

    for cat in categories:
        candidates = [p for p in products if p["category"] == cat]
        if brand_filter != "All":
            brand_matches = [p for p in candidates if p["brand"] == brand_filter]
            if brand_matches:
                candidates = brand_matches

        if not candidates:
            continue

        best_item = None
        best_score = -999
        best_reasons = []

        for p in candidates:
            score = 0
            reasons = []

            if profile["skin_type"] in p["skin_types"]:
                score += 40
                reasons.append(f"formulated for {profile['skin_type'].lower()} skin")

            matched_concerns = [c for c in p["concerns"] if c in profile["concerns"]]
            score += len(matched_concerns) * 25
            if matched_concerns:
                reasons.append(f"targets {' & '.join(matched_concerns).lower()}")

            # Match against CSV biological ingredient_candidates
            matched_actives = [
                act for act in p["actives"]
                if any(t in act.lower() or act.lower() in t for t in target_actives)
            ]
            score += len(matched_actives) * 12
            if matched_actives:
                reasons.append(f"includes {', '.join(matched_actives[:2])} for your concerns")

            if profile["sensitivity"] == "High" and not p["gentle"]:
                score -= 50
            elif profile["sensitivity"] != "Low" and p["gentle"]:
                score += 15
                reasons.append(f"gentle for {profile['sensitivity'].lower()} sensitivity")

            if score > best_score:
                best_score = score
                best_item = p
                best_reasons = reasons

        why = (
            f"Recommended because it is {', '.join(best_reasons)}."
            if best_reasons
            else best_item["desc"]
        )
        actives_label = " + ".join(best_item["actives"][:2])
        generic_name = (
            f"{actives_label} {best_item['category']}"
            if actives_label
            else f"Daily {best_item['category']}"
        )
        routine.append({**best_item, "brand": "", "name": generic_name, "why": why})

    return routine