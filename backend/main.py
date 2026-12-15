
import os
import json
import requests

from dotenv import load_dotenv
from fastapi import FastAPI, UploadFile, HTTPException
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import Response
from pydantic import BaseModel

from google import genai
from google.genai import types


load_dotenv()

app = FastAPI()

from storage import router as storage_router
app.include_router(storage_router)

from chat import router as chat_router
app.include_router(chat_router)

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_methods=["*"],
    allow_headers=["*"]
)


# --------------------------------------------------
# GEMINI PRESCRIPTION EXTRACTION
# --------------------------------------------------

PROMPT = """You read a medical prescription image. Return ONLY a JSON list.
Each item: {"name": str, "morning": int, "afternoon": int, "night": int,
"food": "before" or "after" or "any", "days": int, "unclear": bool}.
morning/afternoon/night = tablets at that time (0 if none). Pattern 1-0-1 means
morning 1, afternoon 0, night 1. If anything is hard to read, guess and set unclear=true."""


@app.post("/extract")
async def extract(file: UploadFile):

    key = os.getenv("GEMINI_API_KEY")

    if not key:
        raise HTTPException(
            500,
            "GEMINI_API_KEY missing in backend/.env"
        )

    data = await file.read()

    client = genai.Client(api_key=key)

    r = client.models.generate_content(
        model=os.getenv("GEMINI_MODEL", "gemini-2.5-flash"),
        contents=[
            types.Part.from_bytes(
                data=data,
                mime_type=file.content_type or "image/jpeg"
            ),
            PROMPT
        ],
        config=types.GenerateContentConfig(
            response_mime_type="application/json"
        ),
    )

    try:
        return json.loads(r.text)

    except Exception:
        raise HTTPException(
            502,
            "Could not read the prescription. Try a clearer photo."
        )


# --------------------------------------------------
# MEDICINE DATA MODEL
# --------------------------------------------------

class Med(BaseModel):

    name: str = ""

    morning: int = 0
    afternoon: int = 0
    night: int = 0

    food: str = "any"
    days: int = 1

    n: int = 1
    lang: str = "ta"


# --------------------------------------------------
# TAMIL AND ENGLISH VOICE TEXT
# --------------------------------------------------

TA = {
    "slots": [
        ("morning", "காலை"),
        ("afternoon", "மதியம்"),
        ("night", "இரவு")
    ],

    "pill": "மாத்திரை",
    "med": "மருந்து",
    "days": "நாட்கள்",

    "before": "உணவுக்கு முன்",
    "after": "உணவுக்குப் பிறகு"
}


EN = {
    "slots": [
        ("morning", "morning"),
        ("afternoon", "afternoon"),
        ("night", "night")
    ],

    "pill": "tablet",
    "med": "Medicine",
    "days": "days",

    "before": "before food",
    "after": "after food"
}


# --------------------------------------------------
# SYNCHRONIZED FRONTEND AND VOICE COLOUR PALETTE
# --------------------------------------------------

COLORS = {

    "ta": [
        "(இளம் பச்சை",
        "நீல",
        "லாவெண்டர் ",
        " மஞ்சள் ",
        "நீல பச்சை",
        "ஊதா "
    ],

    "en": [
        "green",
        "blue",
        "lavender",
        "golden yellow",
        "teal",
        "purple"
    ]

}


# --------------------------------------------------
# GENERATE MEDICINE INSTRUCTIONS
# --------------------------------------------------

def sentence(m: Med):

    lang = m.lang if m.lang in COLORS else "en"

    w = TA if lang == "ta" else EN

    # Medicine number determines its matching frontend colour.
    col = COLORS[lang][(m.n - 1) % 6]

    if lang == "ta":

        parts = [
            f"{col} நிற {w['med']}."
        ]

    else:

        parts = [
            f"The {col} medicine."
        ]

    # Morning, afternoon and night instructions.
    for k, label in w["slots"]:

        c = getattr(m, k)

        if c:

            parts.append(
                f"{label}: {c} {w['pill']}."
            )

    # Food instructions.
    if m.food in ("before", "after"):

        parts.append(
            w[m.food] + "."
        )

    # Duration.
    parts.append(
        f"{m.days} {w['days']}."
    )

    return " ".join(parts)


# --------------------------------------------------
# ELEVENLABS TEXT-TO-SPEECH
# --------------------------------------------------

@app.post("/speak")
def speak(m: Med):

    key = os.getenv("ELEVENLABS_API_KEY")

    if not key:

        raise HTTPException(
            500,
            "ELEVENLABS_API_KEY missing in backend/.env"
        )

    voice = os.getenv(
        "ELEVEN_VOICE_ID",
        "21m00Tcm4TlvDq8ikWAM"
    )

    text = sentence(m)

    r = requests.post(

        f"https://api.elevenlabs.io/v1/text-to-speech/{voice}",

        headers={
            "xi-api-key": key
        },

        json={
            "text": text,
            "model_id": "eleven_multilingual_v2"
        },

        timeout=60
    )

    if r.status_code != 200:

        raise HTTPException(
            502,
            "Voice service failed: " + r.text[:200]
        )

    return Response(
        r.content,
        media_type="audio/mpeg"
    )
