from pathlib import Path
import cv2
import numpy as np

MODEL_PATH = Path(__file__).parent / "skin_model.pth"


class SkinCNNModel:
    def __init__(self):
        self.model = None
        self.classes = []
        self.transform = None
        self._torch = None
        self._Image = None

        if MODEL_PATH.exists():
            try:
                from PIL import Image
                import torch
                import torch.nn as nn
                from torchvision import models, transforms

                ckpt = torch.load(MODEL_PATH, map_location="cpu", weights_only=False)
                self.classes = ckpt["class_names"]
                m = models.efficientnet_b0(weights=None)
                m.classifier[1] = nn.Linear(m.classifier[1].in_features, len(self.classes))
                m.load_state_dict(ckpt["model_state_dict"])
                m.eval()

                self.model = m
                self._torch = torch
                self._Image = Image
                self.transform = transforms.Compose([
                    transforms.Resize((224, 224)),
                    transforms.ToTensor(),
                    transforms.Normalize([0.485, 0.456, 0.406], [0.229, 0.224, 0.225]),
                ])
                print(f"✅ Loaded EfficientNet Skin Model ({self.classes}, Val Acc: {ckpt.get('val_acc')}%)")
            except Exception as e:
                print("⚠️ Could not load EfficientNet model, using CIE-LAB fallback:", e)

    def predict_probs(self, face_crop: np.ndarray) -> dict[str, float] | None:
        if self.model is None or face_crop is None or face_crop.size == 0:
            return None
        rgb = cv2.cvtColor(face_crop, cv2.COLOR_BGR2RGB)
        tensor = self.transform(self._Image.fromarray(rgb)).unsqueeze(0)
        with self._torch.no_grad():
            probs = self._torch.softmax(self.model(tensor), dim=1)[0]
        return {cname: float(probs[i]) for i, cname in enumerate(self.classes)}


cnn_model = SkinCNNModel()


def _skin_mask(roi: np.ndarray) -> np.ndarray:
    """Isolate actual skin pixels (ignores hair, eyebrows, beard, background)."""
    ycrcb = cv2.cvtColor(roi, cv2.COLOR_BGR2YCrCb)
    y_ch, cr, cb = cv2.split(ycrcb)
    mask = (cr >= 132) & (cr <= 176) & (cb >= 76) & (cb <= 128) & (y_ch > 28)

    if np.mean(mask) < 0.15:
        mask = np.ones(roi.shape[:2], dtype=bool)
    return mask


def _roi_stats(roi: np.ndarray) -> dict:
    if roi is None or roi.size == 0 or roi.shape[0] < 10 or roi.shape[1] < 10:
        return {
            "median_L": 140.0,
            "mean_A": 138.0,
            "acne_ratio": 0.0,
            "spot_ratio": 0.0,
            "shine_ratio": 0.0,
            "pore_texture": 2.0,
        }

    h, w = roi.shape[:2]
    mask = _skin_mask(roi)

    eroded = cv2.erode(mask.astype(np.uint8), np.ones((3, 3), np.uint8), iterations=1) > 0
    eval_mask = eroded if np.sum(eroded) >= 25 else mask

    lab_u8 = cv2.cvtColor(roi, cv2.COLOR_BGR2LAB)
    ksize = min(21, max(5, (min(h, w) // 3) | 1))
    bg_lab_u8 = cv2.medianBlur(lab_u8, ksize)

    lab = lab_u8.astype(np.float32)
    bg_lab = bg_lab_u8.astype(np.float32)

    L, A, B = cv2.split(lab)
    bg_L, bg_A, _ = cv2.split(bg_lab)

    # 1. Local Acne / Active Red Bumps
    acne_pixels = ((A - bg_A) > 7.5) & ((bg_L - L) > 2.0) & eval_mask
    acne_ratio = float(np.sum(acne_pixels) / max(1, np.sum(eval_mask)))

    # 2. Local Dark Spots / PIH
    spot_pixels = ((bg_L - L) > 10.5) & eval_mask
    spot_ratio = float(np.sum(spot_pixels) / max(1, np.sum(eval_mask)))

    # 3. Specular Shine / Surface Oiliness
    chroma = np.sqrt((A - 128.0) ** 2 + (B - 128.0) ** 2)
    shine_pixels = (L > 202.0) & (chroma < 22.0) & eval_mask
    shine_ratio = float(np.sum(shine_pixels) / max(1, np.sum(eval_mask)))

    # 4. Pore / Fine Texture
    lap = np.abs(cv2.Laplacian(lab_u8[:, :, 0], cv2.CV_32F))
    lap_vals = lap[eval_mask]
    if lap_vals.size > 0:
        p92 = np.percentile(lap_vals, 92)
        trimmed = lap_vals[lap_vals <= p92]
        pore_texture = float(np.mean(trimmed)) if trimmed.size > 0 else float(np.mean(lap_vals))
    else:
        pore_texture = 2.0

    return {
        "median_L": float(np.median(L[eval_mask])),
        "mean_A": float(np.mean(A[eval_mask])),
        "acne_ratio": acne_ratio,
        "spot_ratio": spot_ratio,
        "shine_ratio": shine_ratio,
        "pore_texture": pore_texture,
    }


def _clamp(val: float, low: int = 8, high: int = 94) -> int:
    return max(low, min(high, int(round(val))))


def analyze_skin(roi_crops: dict, face_crop: np.ndarray) -> list[dict]:
    fh = _roi_stats(roi_crops["forehead"])
    lc = _roi_stats(roi_crops["left_cheek"])
    rc = _roi_stats(roi_crops["right_cheek"])
    ch = _roi_stats(roi_crops["chin"])
    le = _roi_stats(roi_crops["left_eye"])
    re = _roi_stats(roi_crops["right_eye"])

    cheek_L = (lc["median_L"] + rc["median_L"]) / 2.0
    eye_L = (le["median_L"] + re["median_L"]) / 2.0
    cheek_A = (lc["mean_A"] + rc["mean_A"]) / 2.0

    avg_acne = (lc["acne_ratio"] + rc["acne_ratio"] + ch["acne_ratio"] + fh["acne_ratio"]) / 4.0
    avg_spots = (lc["spot_ratio"] + rc["spot_ratio"] + fh["spot_ratio"]) / 3.0
    avg_texture = (lc["pore_texture"] + rc["pore_texture"] + fh["pore_texture"]) / 3.0

    tone_spread = (
        abs(fh["median_L"] - cheek_L)
        + abs(lc["median_L"] - rc["median_L"])
        + abs(ch["median_L"] - cheek_L)
    ) / max(1.0, cheek_L)

    eye_drop = max(0.0, (cheek_L - eye_L) / max(40.0, cheek_L))
    cheek_red_delta = max(0.0, cheek_A - fh["mean_A"])
    redness_raw = max(0.0, cheek_A - 138.0) * 3.8 + cheek_red_delta * 3.5 + avg_acne * 180.0

    # Blend trained EfficientNet-B0 predictions when skin_model.pth is available
    cnn_probs = cnn_model.predict_probs(face_crop)
    lab_acne = _clamp(10 + avg_acne * 1150)
    lab_oil = _clamp(12 + max(fh["shine_ratio"], (lc["shine_ratio"] + rc["shine_ratio"]) / 2.0) * 650)

    if cnn_probs is not None:
        cnn_acne = _clamp(10 + cnn_probs.get("Acne", 0.0) * 84)
        acne_score = _clamp(max(cnn_acne, 0.55 * cnn_acne + 0.45 * lab_acne))
        cnn_oil = 15 + cnn_probs.get("Oily", 0.0) * 75 - cnn_probs.get("Dry", 0.0) * 15
        oiliness_score = _clamp(0.65 * cnn_oil + 0.35 * lab_oil)
    else:
        acne_score = lab_acne
        oiliness_score = lab_oil

    dark_spot_score = _clamp(10 + avg_spots * 950)
    pigmentation_score = _clamp(10 + avg_spots * 520 + tone_spread * 110)
    pore_score = _clamp(10 + max(0.0, avg_texture - 2.2) * 8.5)
    redness_score = _clamp(12 + redness_raw)
    under_eye_score = _clamp(12 + max(0.0, eye_drop - 0.08) * 280)

    metrics = [
        {"key": "Acne", "label": "Acne & Pimples", "score": acne_score},
        {"key": "Dark Spots", "label": "Dark Spots", "score": dark_spot_score},
        {"key": "Pigmentation", "label": "Pigmentation", "score": pigmentation_score},
        {"key": "Visible Pores", "label": "Visible Pores", "score": pore_score},
        {"key": "Redness", "label": "Redness", "score": redness_score},
        {"key": "Under-Eye Darkness", "label": "Under-Eye Darkness", "score": under_eye_score},
        {"key": "Oiliness", "label": "Surface Oiliness", "score": oiliness_score},
    ]

    for m in metrics:
        s = m["score"]
        m["level"] = "High" if s >= 62 else "Moderate" if s >= 36 else "Low"

    return metrics