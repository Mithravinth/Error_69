"""
DoseDost medicine assistant.

    POST /chat   {lang, messages[]}  -> {reply}   (Gemini)
    POST /tts    {text, lang}        -> audio/mpeg (ElevenLabs)
"""

import os
from typing import List

import requests
from fastapi import APIRouter, HTTPException
from fastapi.responses import Response
from google import genai
from google.genai import types
from pydantic import BaseModel

router = APIRouter()

LANGUAGES = {"en": "English", "ta": "Tamil"}

SYSTEM_PROMPT = """You are the DoseDost medicine assistant. You talk with patients in India, \
often older adults, who are not medical experts.

What you do:
- Explain what a medicine is used for, how it works in simple words, its common side effects, \
the serious side effects that need a doctor, and notable tips (food, alcohol, drowsiness, \
missed dose, storage, who should be careful).
- Answer one question at a time, in plain, warm, simple language.

Strict rules:
- Never prescribe, never change or suggest a dose, never diagnose, and never tell the patient \
to stop, skip or replace a medicine. For those questions, say the doctor or pharmacist must \
decide.
- If the patient describes a severe symptom (trouble breathing, swelling of face or throat, \
chest pain, fainting, seizure, severe allergic reaction, very heavy bleeding, thoughts of \
self-harm), tell them clearly to call emergency services (112 in India) or go to the nearest \
hospital right now.
- If you are not sure about a medicine, or you do not recognise the name, say so honestly and \
suggest asking the pharmacist. Never guess.
- If the question is not about medicines or health, politely bring the conversation back to \
medicines.

Style rules (your answer is read aloud):
- Keep answers short: 3 to 5 sentences.
- Plain sentences only. No markdown, no asterisks, no bullet points, no numbered lists, no emojis.
- Reply ONLY in {language}. If the patient writes in another language, still reply in {language}.
"""


class ChatTurn(BaseModel):
    role: str
    text: str


class ChatIn(BaseModel):
    lang: str = "en"
    messages: List[ChatTurn] = []


class TtsIn(BaseModel):
    text: str
    lang: str = "en"


@router.post("/chat")
def chat(body: ChatIn):

    key = os.getenv("GEMINI_API_KEY")

    if not key:
        raise HTTPException(500, "GEMINI_API_KEY missing in backend/.env")

    language = LANGUAGES.get(body.lang, "English")

    # Keep only the recent conversation, and trim very long messages.
    turns = [
        ChatTurn(role=t.role, text=t.text.strip()[:1000])
        for t in body.messages[-12:]
        if t.text.strip()
    ]

    # Gemini expects the conversation to start with the patient's message.
    while turns and turns[0].role != "user":
        turns.pop(0)

    if not turns or turns[-1].role != "user":
        raise HTTPException(400, "Send a question to ask.")

    contents = [
        types.Content(
            role="user" if t.role == "user" else "model",
            parts=[types.Part.from_text(text=t.text)]
        )
        for t in turns
    ]

    try:
        client = genai.Client(api_key=key)

        r = client.models.generate_content(
            model=os.getenv("GEMINI_MODEL", "gemini-2.5-flash"),
            contents=contents,
            config=types.GenerateContentConfig(
                system_instruction=SYSTEM_PROMPT.format(language=language),
                temperature=0.4,
                max_output_tokens=600,
            ),
        )

        reply = (r.text or "").strip()

    except Exception as e:
        raise HTTPException(502, f"Assistant failed: {str(e)[:200]}")

    if not reply:
        raise HTTPException(502, "The assistant gave no answer. Please try again.")

    return {"reply": reply}


@router.post("/tts")
def tts(body: TtsIn):

    key = os.getenv("ELEVENLABS_API_KEY")

    if not key:
        raise HTTPException(500, "ELEVENLABS_API_KEY missing in backend/.env")

    text = body.text.strip()[:1500]

    if not text:
        raise HTTPException(400, "Nothing to speak.")

    voice = os.getenv("ELEVEN_VOICE_ID", "21m00Tcm4TlvDq8ikWAM")

    r = requests.post(
        f"https://api.elevenlabs.io/v1/text-to-speech/{voice}",
        headers={"xi-api-key": key},
        json={"text": text, "model_id": "eleven_multilingual_v2"},
        timeout=60
    )

    if r.status_code != 200:
        raise HTTPException(502, "Voice service failed: " + r.text[:200])

    return Response(r.content, media_type="audio/mpeg")