import os, json, requests
from dotenv import load_dotenv
from fastapi import FastAPI, UploadFile, HTTPException
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import Response
from pydantic import BaseModel
from google import genai
from google.genai import types

load_dotenv()
app = FastAPI()
app.add_middleware(CORSMiddleware, allow_origins=["*"], allow_methods=["*"], allow_headers=["*"])

PROMPT = """You read a medical prescription image. Return ONLY a JSON list.
Each item: {"name": str, "morning": int, "afternoon": int, "night": int,
"food": "before" or "after" or "any", "days": int, "unclear": bool}.
morning/afternoon/night = tablets at that time (0 if none). Pattern 1-0-1 means
morning 1, afternoon 0, night 1. If anything is hard to read, guess and set unclear=true."""

@app.post("/extract")
async def extract(file: UploadFile):
    key = os.getenv("GEMINI_API_KEY")
    if not key:
        raise HTTPException(500, "GEMINI_API_KEY missing in backend/.env")
    data = await file.read()
    client = genai.Client(api_key=key)
    r = client.models.generate_content(
        model=os.getenv("GEMINI_MODEL", "gemini-2.5-flash"),
        contents=[types.Part.from_bytes(data=data, mime_type=file.content_type or "image/jpeg"), PROMPT],
        config=types.GenerateContentConfig(response_mime_type="application/json"),
    )
    try:
        return json.loads(r.text)
    except Exception:
        raise HTTPException(502, "Could not read the prescription. Try a clearer photo.")

class Med(BaseModel):
    name: str = ""
    morning: int = 0
    afternoon: int = 0
    night: int = 0
    food: str = "any"
    days: int = 1
    n: int = 1  # medicine number shown to the patient
    lang: str = "ta"

# Tamil sentence parts. Ask a Tamil speaker to check these before the demo.
TA = {"slots": [("morning", "காலை"), ("afternoon", "மதியம்"), ("night", "இரவு")],
      "pill": "மாத்திரை", "med": "மருந்து", "days": "நாட்கள்",
      "before": "உணவுக்கு முன்", "after": "உணவுக்குப் பிறகு"}
EN = {"slots": [("morning", "morning"), ("afternoon", "afternoon"), ("night", "night")],
      "pill": "tablet", "med": "Medicine", "days": "days",
      "before": "before food", "after": "after food"}
COLORS = {
    "ta": ["சிவப்பு", "பச்சை", "மஞ்சள்", "நீலம்", "ஊதா", "பழுப்பு"],
    "en": ["red", "green", "yellow", "blue", "purple", "brown"],
}
def sentence(m: Med):
    w = TA if m.lang == "ta" else EN
    col = COLORS[m.lang if m.lang in COLORS else "en"][(m.n - 1) % 6]
    parts = [f"{col} {w['med']}." if m.lang == "ta" else f"The {col} medicine."]
    for k, label in w["slots"]:
        c = getattr(m, k)
        if c:
            parts.append(f"{label}: {c} {w['pill']}.")
    if m.food in ("before", "after"):
        parts.append(w[m.food] + ".")
    parts.append(f"{m.days} {w['days']}.")
    return " ".join(parts)

@app.post("/speak")
def speak(m: Med):
    key = os.getenv("ELEVENLABS_API_KEY")
    if not key:
        raise HTTPException(500, "ELEVENLABS_API_KEY missing in backend/.env")
    voice = os.getenv("ELEVEN_VOICE_ID", "21m00Tcm4TlvDq8ikWAM")
    r = requests.post(
        f"https://api.elevenlabs.io/v1/text-to-speech/{voice}",
        headers={"xi-api-key": key},
        json={"text": sentence(m), "model_id": "eleven_multilingual_v2"},
        timeout=60,
    )
    if r.status_code != 200:
        raise HTTPException(502, "Voice service failed: " + r.text[:200])
    return Response(r.content, media_type="audio/mpeg")
