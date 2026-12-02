import base64
import cv2
import numpy as np


face_cascade = cv2.CascadeClassifier(
    cv2.data.haarcascades + "haarcascade_frontalface_default.xml"
)


def decode_image(file_bytes: bytes) -> np.ndarray:
    arr = np.frombuffer(file_bytes, np.uint8)
    img = cv2.imdecode(arr, cv2.IMREAD_COLOR)
    if img is None:
        raise ValueError("Invalid image file.")
    # Resize large selfies for consistent, fast processing
    h, w = img.shape[:2]
    max_width = 640
    if w > max_width:
        scale = max_width / w
        img = cv2.resize(img, (max_width, int(h * scale)), interpolation=cv2.INTER_AREA)
    return img


def check_image_quality(face_crop: np.ndarray) -> dict:
    gray = cv2.cvtColor(face_crop, cv2.COLOR_BGR2GRAY)
    brightness = float(np.mean(gray))
    blur_score = float(cv2.Laplacian(gray, cv2.CV_64F).var())

    warnings = []
    hard_fail = False
    if brightness < 45:
        warnings.append("Image is too dark; please retake in natural daylight or bright indoor light.")
        hard_fail = True
    elif brightness < 65:
        warnings.append("Image is slightly dark; try facing a window or bright light.")
    elif brightness > 210:
        warnings.append("Image is overexposed; glare may affect oiliness detection.")
    if blur_score < 25:
        warnings.append("Image is too blurry; hold the camera steady and retake.")
        hard_fail = True
    elif blur_score < 45:
        warnings.append("Image appears slightly blurry; hold the camera steady.")

    return {
        "brightness": round(brightness, 1),
        "sharpness": round(blur_score, 1),
        "quality_ok": len(warnings) == 0,
        "hard_fail": hard_fail,
        "warnings": warnings,
    }


def detect_face_and_rois(img: np.ndarray) -> dict:
    gray = cv2.cvtColor(img, cv2.COLOR_BGR2GRAY)
    faces = face_cascade.detectMultiScale(
        gray, scaleFactor=1.15, minNeighbors=5, minSize=(90, 90)
    )

    h_img, w_img = img.shape[:2]
    if len(faces) > 0:
        # Pick largest detected face
        x, y, w, h = sorted(faces, key=lambda b: b[2] * b[3], reverse=True)[0]
        x, y, w, h = int(x), int(y), int(w), int(h)
        detected = True
    else:
        # Fallback centered portrait crop if angle/lighting prevented cascade match
        w = int(w_img * 0.55)
        h = int(h_img * 0.65)
        x = (w_img - w) // 2
        y = (h_img - h) // 2
        detected = False

    # Define 5 anatomical facial zones (6 areas) relative to face bounding box
    rois_coords = {
        "forehead":    (x + int(w * 0.25), y + int(h * 0.08), int(w * 0.50), int(h * 0.18)),
        "left_eye":    (x + int(w * 0.14), y + int(h * 0.46), int(w * 0.24), int(h * 0.10)),
        "right_eye":   (x + int(w * 0.62), y + int(h * 0.46), int(w * 0.24), int(h * 0.10)),
        "left_cheek":  (x + int(w * 0.12), y + int(h * 0.56), int(w * 0.26), int(h * 0.20)),
        "right_cheek": (x + int(w * 0.62), y + int(h * 0.56), int(w * 0.26), int(h * 0.20)),
        "chin":        (x + int(w * 0.33), y + int(h * 0.84), int(w * 0.34), int(h * 0.13)),
    }

    roi_crops = {}
    annotated = img.copy()
    cv2.rectangle(annotated, (x, y), (x + w, y + h), (235, 190, 50), 2)

    colors = {
        "forehead": (90, 210, 120),
        "left_eye": (60, 220, 250),
        "right_eye": (60, 220, 250),
        "left_cheek": (70, 145, 250),
        "right_cheek": (70, 145, 250),
        "chin": (70, 145, 250),
    }

    for name, (rx, ry, rw, rh) in rois_coords.items():
        rx2 = max(0, min(w_img, rx + rw))
        ry2 = max(0, min(h_img, ry + rh))
        rx1 = max(0, rx)
        ry1 = max(0, ry)
        roi_crops[name] = img[ry1:ry2, rx1:rx2]
        cv2.rectangle(annotated, (rx1, ry1), (rx2, ry2), colors[name], 2)

    face_crop = img[max(0, y):min(h_img, y + h), max(0, x):min(w_img, x + w)]
    quality = check_image_quality(face_crop)

    _, buf = cv2.imencode(".png", annotated)
    annotated_b64 = "data:image/png;base64," + base64.b64encode(buf).decode("utf-8")

    return {
        "face_detected": detected,
        "face_box": {"x": x, "y": y, "w": w, "h": h},
        "quality": quality,
        "roi_crops": roi_crops,
        "face_crop": face_crop,
        "annotated_image": annotated_b64,
    }