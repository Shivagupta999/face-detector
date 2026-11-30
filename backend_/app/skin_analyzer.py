import cv2
import numpy as np


class SkinCNNModel:
    """
    Optional Deep Learning Hook:
    When you train a PyTorch/TensorFlow model (e.g., EfficientNet-B0 on acne/pigmentation datasets),
    load the weights in __init__ and return predicted probabilities in predict().
    """
    def __init__(self, weights_path: str | None = None):
        self.model = None
        # Example PyTorch setup:
        # if weights_path:
        #     import torch
        #     self.model = torch.load(weights_path, map_location="cpu")
        #     self.model.eval()

    def predict(self, face_crop: np.ndarray) -> dict | None:
        if self.model is None:
            return None
        # Run tensor preprocessing & inference here
        return None


cnn_model = SkinCNNModel()


def _roi_stats(roi: np.ndarray) -> dict:
    if roi.size == 0:
        return {"lum": 128.0, "std": 10.0, "redness": 0.05, "shine": 0.02, "acne": 0.01, "texture": 5.0}

    b, g, r = cv2.split(roi.astype(np.float32))
    gray = cv2.cvtColor(roi, cv2.COLOR_BGR2GRAY).astype(np.float32)

    lum = float(np.mean(gray))
    std = float(np.std(gray))

    # Erythema / redness index
    red_idx = np.maximum(0.0, (r - g) / (r + g + 1.0))
    redness = float(np.mean(red_idx))

    # Specular shine (high brightness + low HSV saturation)
    hsv = cv2.cvtColor(roi, cv2.COLOR_BGR2HSV)
    sat = hsv[:, :, 1] / 255.0
    val = hsv[:, :, 2]
    shine = float(np.mean((val > 195) & (sat < 0.22)))

    # Red-dominant inflamed pixel cluster proxy
    acne_mask = (r - g > 28) & (r - b > 36) & (gray < 185)
    acne = float(np.mean(acne_mask))

    # Surface texture / pore proxy using horizontal Sobel gradient
    sobelx = cv2.Sobel(gray, cv2.CV_32F, 1, 0, ksize=3)
    texture = float(np.mean(np.abs(sobelx)))

    return {
        "lum": lum,
        "std": std,
        "redness": redness,
        "shine": shine,
        "acne": acne,
        "texture": texture,
    }


def _clamp(val: float, low: int = 8, high: int = 95) -> int:
    return max(low, min(high, int(round(val))))


def analyze_skin(roi_crops: dict, face_crop: np.ndarray) -> list[dict]:
    # Check if a trained CNN model is plugged in
    cnn_preds = cnn_model.predict(face_crop)
    if cnn_preds is not None:
        return cnn_preds

    fh = _roi_stats(roi_crops["forehead"])
    lc = _roi_stats(roi_crops["left_cheek"])
    rc = _roi_stats(roi_crops["right_cheek"])
    ch = _roi_stats(roi_crops["chin"])
    le = _roi_stats(roi_crops["left_eye"])
    re = _roi_stats(roi_crops["right_eye"])

    cheek_lum = (lc["lum"] + rc["lum"]) / 2.0
    eye_lum = (le["lum"] + re["lum"]) / 2.0
    avg_redness = (lc["redness"] + rc["redness"] + ch["redness"]) / 3.0
    avg_acne = (lc["acne"] + rc["acne"] + fh["acne"] + ch["acne"]) / 4.0
    avg_std = (lc["std"] + rc["std"] + fh["std"]) / 3.0
    avg_tex = (lc["texture"] + rc["texture"] + fh["texture"]) / 3.0

    metrics = [
        {"key": "Acne", "label": "Acne & Pimples", "score": _clamp(avg_acne * 260 + avg_tex * 0.45)},
        {"key": "Dark Spots", "label": "Dark Spots", "score": _clamp((avg_std - 10) * 2.1)},
        {"key": "Pigmentation", "label": "Pigmentation", "score": _clamp((avg_std - 8) * 1.8 + abs(fh["lum"] - cheek_lum) * 0.8)},
        {"key": "Visible Pores", "label": "Visible Pores", "score": _clamp(avg_tex * 2.1)},
        {"key": "Redness", "label": "Redness", "score": _clamp(avg_redness * 370)},
        {"key": "Under-Eye Darkness", "label": "Under-Eye Darkness", "score": _clamp((cheek_lum - eye_lum) * 2.5 + 18)},
        {"key": "Oiliness", "label": "Surface Oiliness", "score": _clamp(fh["shine"] * 340 + 12)},
    ]

    for m in metrics:
        s = m["score"]
        m["level"] = "High" if s >= 62 else "Moderate" if s >= 36 else "Low"

    return metrics