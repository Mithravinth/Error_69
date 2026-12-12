
# DoseDost
Prescription photo -> Gemini reads it -> pharmacist checks -> text-free picture plan with Tamil/English voice (ElevenLabs).

## Run
Backend:
    cd backend && python3 -m venv venv && source venv/bin/activate
    pip install -r requirements.txt
    cp .env.example .env     # then paste your keys
    uvicorn main:app --reload --port 8000
Frontend (new terminal):
    cd frontend && npm install && npm run dev
Open the link Vite prints. Use "Use sample prescription" if the internet is slow.

# Error_69

