from fastapi import FastAPI, File, UploadFile, HTTPException
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel

from .face_detector import decode_image, detect_face_and_rois
from .skin_analyzer import analyze_skin
from .profile_engine import SkinMetric, QuizAnswers, generate_skin_profile
from .recommender import recommend_routine, get_available_brands


app = FastAPI(title="DermaSense AI API", version="1.0.0")

app.add_middleware(
    CORSMiddleware,
    allow_origins=[
        "http://localhost:5173",
        "http://127.0.0.1:5173",
        "http://localhost:5174",
        "http://127.0.0.1:5174",
    ],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)


class ProfileRequest(BaseModel):
    metrics: list[SkinMetric]
    answers: QuizAnswers
    brand_filter: str = "All"


@app.get("/api/health")
def health():
    return {"status": "ok"}


@app.post("/api/analyze-face")
async def analyze_face_endpoint(file: UploadFile = File(...)):
    try:
        contents = await file.read()
        img = decode_image(contents)
        detection = detect_face_and_rois(img)
        metrics = analyze_skin(detection["roi_crops"], detection["face_crop"])

        return {
            "face_detected": detection["face_detected"],
            "face_box": detection["face_box"],
            "quality": detection["quality"],
            "annotated_image": detection["annotated_image"],
            "metrics": metrics,
        }
    except ValueError as e:
        raise HTTPException(status_code=400, detail=str(e))
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"Analysis failed: {str(e)}")


@app.post("/api/profile-and-recommend")
def profile_and_recommend_endpoint(payload: ProfileRequest):
    profile = generate_skin_profile(payload.metrics, payload.answers)
    routine = recommend_routine(profile, payload.brand_filter)
    return {
        "profile": profile,
        "routine": routine,
        "available_brands": get_available_brands(),
    }