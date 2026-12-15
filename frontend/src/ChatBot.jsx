import { useState, useRef, useEffect } from "react";
import {
  MessageCircle,
  Mic,
  Send,
  Volume2,
  VolumeX,
  Square,
  X
} from "lucide-react";
import "./chat.css";

const API_BASE =
  import.meta.env.VITE_API_BASE_URL || "/api";

const TEXT = {
  en: {
    greeting:
      "Hello! I am the DoseDost assistant. Ask me about any medicine: what it is for, its side effects, or how to take it.",
    placeholder: "Ask about a medicine…",
    thinking: "Thinking…",
    listening: "Listening… speak now",
    error: "Sorry, something went wrong. Please try again.",
    note:
      "General information only. Ask your doctor or pharmacist before changing any medicine."
  },
  ta: {
    greeting:
      "வணக்கம்! நான் DoseDost உதவியாளர். எந்த மருந்தைப் பற்றியும் கேளுங்கள்: அது எதற்காக, அதன் பக்கவிளைவுகள், அதை எப்படி எடுக்க வேண்டும்.",
    placeholder: "மருந்தைப் பற்றி கேளுங்கள்…",
    thinking: "யோசிக்கிறேன்…",
    listening: "கேட்கிறேன்… பேசுங்கள்",
    error: "மன்னிக்கவும், ஏதோ தவறு நடந்தது. மீண்டும் முயற்சிக்கவும்.",
    note:
      "இது பொதுவான தகவல் மட்டுமே. எந்த மருந்தையும் மாற்றும் முன் மருத்துவர் அல்லது மருந்தாளரிடம் கேளுங்கள்."
  }
};

const SpeechRecognitionAPI =
  typeof window !== "undefined"
    ? window.SpeechRecognition || window.webkitSpeechRecognition
    : null;

export default function ChatBot() {
  const [open, setOpen] = useState(false);
  const [lang, setLang] = useState(null); // null until the user chooses
  const [messages, setMessages] = useState([]);
  const [input, setInput] = useState("");
  const [busy, setBusy] = useState(false);
  const [listening, setListening] = useState(false);
  const [speaking, setSpeaking] = useState(false);
  const [voiceOn, setVoiceOn] = useState(true);

  const audioRef = useRef(null);
  const speakId = useRef(0);
  const recRef = useRef(null);
  const endRef = useRef(null);

  // Keep the newest message in view.
  useEffect(() => {
    endRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages, busy, open, lang]);

  // Stop everything when the component goes away.
  useEffect(() => {
    return () => {
      speakId.current++;
      audioRef.current?.pause();
      recRef.current?.abort?.();
    };
  }, []);

  function stopSpeaking() {
    speakId.current++;

    if (audioRef.current) {
      audioRef.current.pause();
      audioRef.current.onended = null;
      audioRef.current.onerror = null;
      audioRef.current = null;
    }

    setSpeaking(false);
  }

  function stopListening() {
    recRef.current?.abort?.();
    setListening(false);
  }

  // Read a message aloud with the backend voice (ElevenLabs).
  async function speak(text, language) {
    stopSpeaking();

    const id = ++speakId.current;

    try {
      setSpeaking(true);

      const r = await fetch(`${API_BASE}/tts`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ text, lang: language })
      });

      if (!r.ok) throw new Error("Voice failed");

      const blob = await r.blob();

      if (id !== speakId.current) return;

      const url = URL.createObjectURL(blob);
      const audio = new Audio(url);

      const finish = () => {
        URL.revokeObjectURL(url);

        if (id === speakId.current) {
          audioRef.current = null;
          setSpeaking(false);
        }
      };

      audio.onended = finish;
      audio.onerror = finish;

      audioRef.current = audio;

      await audio.play();
    } catch {
      if (id === speakId.current) setSpeaking(false);
    }
  }

  function chooseLanguage(code) {
    const greeting = TEXT[code].greeting;

    setLang(code);
    setMessages([{ role: "assistant", text: greeting }]);

    if (voiceOn) speak(greeting, code);
  }

  async function send(raw) {
    const text = (raw || "").trim();

    if (!text || busy || !lang) return;

    stopSpeaking();

    const history = [...messages, { role: "user", text }];

    setMessages(history);
    setInput("");
    setBusy(true);

    try {
      const r = await fetch(`${API_BASE}/chat`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          lang,
          messages: history
            .filter(m => !m.error)
            .map(({ role, text: t }) => ({ role, text: t }))
        })
      });

      if (!r.ok) throw new Error("Chat failed");

      const { reply } = await r.json();

      setMessages([...history, { role: "assistant", text: reply }]);

      if (voiceOn) speak(reply, lang);
    } catch {
      setMessages([
        ...history,
        { role: "assistant", text: TEXT[lang].error, error: true }
      ]);
    }

    setBusy(false);
  }

  // Speak a question instead of typing it.
  function toggleListening() {
    if (listening) {
      stopListening();
      return;
    }

    if (!SpeechRecognitionAPI) return;

    stopSpeaking();

    const rec = new SpeechRecognitionAPI();

    rec.lang = lang === "ta" ? "ta-IN" : "en-IN";
    rec.interimResults = false;
    rec.maxAlternatives = 1;

    rec.onresult = e => {
      const transcript = e.results?.[0]?.[0]?.transcript;

      if (transcript) send(transcript);
    };

    rec.onend = () => setListening(false);
    rec.onerror = () => setListening(false);

    recRef.current = rec;

    try {
      rec.start();
      setListening(true);
    } catch {
      setListening(false);
    }
  }

  function toggleOpen() {
    if (open) {
      stopSpeaking();
      stopListening();
    }

    setOpen(!open);
  }

  const t = lang ? TEXT[lang] : null;

  return (
    <>
      {open && (
        <section
          className="chat-panel"
          role="dialog"
          aria-label="DoseDost assistant"
        >

          <header className="chat-head">

            <strong>DoseDost assistant</strong>

            <div className="chat-head-actions">

              {speaking && (
                <button
                  onClick={stopSpeaking}
                  aria-label="Stop speaking"
                  title="Stop speaking"
                >
                  <Square size={16} />
                </button>
              )}

              {lang && (
                <button
                  onClick={() => {
                    if (voiceOn) stopSpeaking();
                    setVoiceOn(!voiceOn);
                  }}
                  aria-label={voiceOn ? "Turn voice off" : "Turn voice on"}
                  title={voiceOn ? "Voice on" : "Voice off"}
                >
                  {voiceOn ? <Volume2 size={18} /> : <VolumeX size={18} />}
                </button>
              )}

              <button
                onClick={toggleOpen}
                aria-label="Close assistant"
                title="Close"
              >
                <X size={18} />
              </button>

            </div>

          </header>

          <div className="chat-body">

            {!lang ? (

              <div className="chat-msg assistant chat-lang">

                <p>
                  Which language would you like to talk in?
                  <br />
                  எந்த மொழியில் பேச விரும்புகிறீர்கள்?
                </p>

                <div className="chat-lang-buttons">

                  <button
                    className="go"
                    onClick={() => chooseLanguage("en")}
                  >
                    English
                  </button>

                  <button
                    className="go"
                    onClick={() => chooseLanguage("ta")}
                  >
                    தமிழ்
                  </button>

                </div>

              </div>

            ) : (

              <>
                {messages.map((m, i) => (
                  <div
                    key={i}
                    className={
                      "chat-msg " +
                      m.role +
                      (m.error ? " error" : "")
                    }
                  >
                    {m.text}
                  </div>
                ))}

                {busy && (
                  <div className="chat-msg assistant typing">
                    {t.thinking}
                  </div>
                )}
              </>

            )}

            <div ref={endRef} />

          </div>

          {lang && (
            <footer className="chat-foot">

              {listening && (
                <p className="chat-listening">{t.listening}</p>
              )}

              <div className="chat-input-row">

                {SpeechRecognitionAPI && (
                  <button
                    className={"chat-mic" + (listening ? " on" : "")}
                    onClick={toggleListening}
                    disabled={busy}
                    aria-label={listening ? "Stop listening" : "Speak your question"}
                    title={listening ? "Stop" : "Speak"}
                  >
                    <Mic size={20} />
                  </button>
                )}

                <input
                  value={input}
                  placeholder={t.placeholder}
                  onChange={e => setInput(e.target.value)}
                  onKeyDown={e => {
                    if (e.key === "Enter") send(input);
                  }}
                />

                <button
                  className="chat-send"
                  onClick={() => send(input)}
                  disabled={busy || !input.trim()}
                  aria-label="Send"
                >
                  <Send size={19} />
                </button>

              </div>

              <p className="chat-note">{t.note}</p>

            </footer>
          )}

        </section>
      )}

      <button
        className={
          "chat-orb" + (speaking || listening ? " active" : "")
        }
        onClick={toggleOpen}
        aria-label={open ? "Close assistant" : "Open medicine assistant"}
        title="Ask about your medicine"
      >
        {open ? <X size={28} /> : <MessageCircle size={30} />}
      </button>
    </>
  );
}