import { useState, useRef, useEffect } from "react";
import {
  Sun,
  Sunrise,
  Moon,
  Volume2,
  Pill,
  Utensils,
  ArrowRight,
  Pause,
  RotateCcw,
  ShieldCheck
} from "lucide-react";

const API_BASE =
  import.meta.env.VITE_API_BASE_URL || "/api";

const SAMPLE = [
  { name: "Paracetamol 500 mg", morning: 1, afternoon: 0, night: 1, food: "after", days: 5 },
  { name: "Amoxicillin 250 mg", morning: 1, afternoon: 1, night: 1, food: "before", days: 7 },
];
const COLORS = [
  "#72B7A1", // Sage green
  "#82A9D6", // Soft blue
  "#D6A5C9", // Dusty lavender
  "#E5B96F", // Soft golden yellow
  "#83B8C4", // Muted teal
  "#B5A2D8"  // Soft purple
];const NAMES = [
  "Sage",
  "Blue",
  "Lavender",
  "Gold",
  "Teal",
  "Purple"
];const SHAPES = ["50%", "8px", "50% 50% 0 50%", "50% 0", "0", "30% 70% 70% 30%"];
const blank = () => ({ name: "", morning: 0, afternoon: 0, night: 0, food: "any", days: 1 });

function pickPhoto(file, cb) {
  if (!file) return;
  const r = new FileReader();
  r.onload = () => cb(r.result);
  r.readAsDataURL(file);
}
export default function App() {
  const [step, setStep] = useState("upload");
  const [meds, setMeds] = useState([]);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  const [lang, setLang] = useState("ta");
  const [preview, setPreview] = useState("");
  const file = useRef(null);

  async function readPhoto() {
    const f = file.current?.files?.[0];
    if (!f) return setErr("Choose or take a photo of the prescription first.");
    setBusy(true); setErr("");
    try {
      const fd = new FormData(); fd.append("file", f);
      const r = await fetch(`${API_BASE}/extract`, { method: "POST", body: fd });
      if (!r.ok) throw new Error((await r.json()).detail || "Request failed");
      setMeds(await r.json()); setStep("review");
    } catch (e) { setErr(e.message); }
    setBusy(false);
  }
  const edit = (i, k, v) => setMeds(m => m.map((x, j) => (j === i ? { ...x, [k]: v } : x)));

  if (step === "upload") return (
    <main className="wrap">
      <h1>DoseDost</h1>
      <p className="sub">Turn a prescription into a plan with no words. Pharmacist step first.</p>
      <label className="drop">
        {preview ? <img src={preview} alt="Prescription preview" /> : "Tap to take or choose a photo"}
        <input ref={file} type="file" accept="image/*" capture="environment" hidden
          onChange={e => setPreview(e.target.files[0] ? URL.createObjectURL(e.target.files[0]) : "")} />
      </label>
      {err && <p className="err">{err}</p>}
      <button className="go" onClick={readPhoto} disabled={busy}>{busy ? "Reading prescription…" : "Read prescription"}</button>
      <button className="ghost" onClick={() => { setMeds(SAMPLE); setStep("review"); }}>Use sample prescription</button>
    </main>
  );

  if (step === "review") return (
    <main className="wrap">
      <h1>Pharmacist check</h1>
      <p className="sub">Fix anything wrong. Rows marked in red were hard to read.</p>
      {meds.map((m, i) => (
        <section key={i} className={"card" + (m.unclear ? " warn" : "")}>
          <input className="name" value={m.name} placeholder="Medicine name" onChange={e => edit(i, "name", e.target.value)} />
          <div className="grid">
            {[["morning", "Morning"], ["afternoon", "Afternoon"], ["night", "Night"]].map(([k, l]) => (
              <label key={k}>{l}<input type="number" min="0" max="4" value={m[k]} onChange={e => edit(i, k, +e.target.value)} /></label>
            ))}
            <label>Days<input type="number" min="1" max="30" value={m.days} onChange={e => edit(i, "days", +e.target.value)} /></label>
            <label>Food
              <select value={m.food} onChange={e => edit(i, "food", e.target.value)}>
                <option value="before">Before food</option><option value="after">After food</option><option value="any">Any time</option>
              </select></label>
          </div>
          <label className="photo">Photo of the medicine
  <input type="file" accept="image/*" onChange={e => pickPhoto(e.target.files[0], d => edit(i, "photo", d))} />
</label>
{m.photo && <img className="thumb" src={m.photo} alt="Medicine" />}
          <button className="ghost" onClick={() => setMeds(meds.filter((_, j) => j !== i))}>Remove</button>
        </section>
      ))}
      <button className="ghost" onClick={() => setMeds([...meds, blank()])}>Add medicine</button>
      <div className="row">
        <button className="ghost" onClick={() => setStep("upload")}>Back</button>
        <select value={lang} onChange={e => setLang(e.target.value)}>
          <option value="ta">Voice: Tamil</option><option value="en">Voice: English</option></select>
        <button className="go" onClick={() => setStep("legend")}>Approve</button>
      </div>
    </main>
  );
    if (step === "legend") return (
    <main className="wrap">
      <h1>Medicine legend</h1>
      <p className="sub">Stick the matching colour on each medicine, then show the patient the plan.</p>
      <table className="legend">
        <thead><tr><th>Colour</th><th>Medicine</th><th>Photo</th></tr></thead>
        <tbody>
          {meds.map((m, i) => (
            <tr key={i}>
              <td><span className="sw" style={{ background: COLORS[i % 6], borderRadius: SHAPES[i % 6] }} />{NAMES[i % 6]}</td>
              <td>{m.name || "Unnamed"}</td>
              <td>{m.photo && <img className="thumb" src={m.photo} alt="" />}</td>
            </tr>
          ))}
        </tbody>
      </table>
      <div className="row">
        <button className="ghost" onClick={() => setStep("review")}>Back</button>
        <button className="ghost" onClick={() => window.print()}>Print legend</button>
        <button className="go" onClick={() => setStep("patient")}>Show patient plan</button>
      </div>
    </main>
  );
  return <Plan meds={meds} lang={lang} back={() => setStep("review")} />;
}


// Patient screen with visual medicine schedule and audio controls.

function Plan({ meds, lang, back }) {
  const [playing, setPlaying] = useState(-1);
  const [paused, setPaused] = useState(false);
  const [audioUrls, setAudioUrls] = useState({});

  const audioRef = useRef(null);
  const playingRef = useRef(-1);
  const requestRef = useRef(0);
  const urlsRef = useRef({});

  // Stop the current audio without deleting its cached file.
  function stopAudio() {
    if (audioRef.current) {
      audioRef.current.pause();
      audioRef.current.currentTime = 0;
      audioRef.current.onended = null;
      audioRef.current.onerror = null;
      audioRef.current = null;
    }

    playingRef.current = -1;
    setPlaying(-1);
    setPaused(false);
  }

  // Clean up audio when leaving the patient screen.
  useEffect(() => {
    return () => {
      requestRef.current++;

      if (audioRef.current) {
        audioRef.current.pause();
        audioRef.current = null;
      }

      Object.values(urlsRef.current).forEach(url => {
        URL.revokeObjectURL(url);
      });

      urlsRef.current = {};
    };
  }, []);

  // Play, pause or resume medicine instructions.
  async function play(m, i) {

    // If this medicine is already playing, pause or resume it.
    if (playingRef.current === i && audioRef.current) {
      const audio = audioRef.current;

      if (audio.paused) {
        try {
          await audio.play();
          setPaused(false);
        } catch (error) {
          console.error("Resume failed:", error);
        }
      } else {
        audio.pause();
        setPaused(true);
      }

      return;
    }

    // Invalidate any previous pending audio request.
    const requestId = ++requestRef.current;

    stopAudio();

    playingRef.current = i;
    setPlaying(i);
    setPaused(false);

    try {
      let audioUrl = urlsRef.current[i];

      // Generate audio only if it has not been generated before.
      if (!audioUrl) {
        const response = await fetch(`${API_BASE}/speak`, {
          method: "POST",
          headers: {
            "Content-Type": "application/json"
          },
          body: JSON.stringify({
            ...m,
            n: i + 1,
            lang
          })
        });

        if (!response.ok) {
          throw new Error("Audio generation failed");
        }

        const blob = await response.blob();

        audioUrl = URL.createObjectURL(blob);

        // Ignore results from outdated requests.
        if (requestId !== requestRef.current) {
          URL.revokeObjectURL(audioUrl);
          return;
        }

        urlsRef.current = {
          ...urlsRef.current,
          [i]: audioUrl
        };

        setAudioUrls({ ...urlsRef.current });
      }

      if (requestId !== requestRef.current) {
        return;
      }

      const audio = new Audio(audioUrl);

      audio.onended = () => {
        if (requestId === requestRef.current) {
          audioRef.current = null;
          playingRef.current = -1;
          setPlaying(-1);
          setPaused(false);
        }
      };

      audio.onerror = () => {
        if (requestId === requestRef.current) {
          audioRef.current = null;
          playingRef.current = -1;
          setPlaying(-1);
          setPaused(false);
        }
      };

      audioRef.current = audio;

      await audio.play();

    } catch (error) {
      if (requestId === requestRef.current) {
        console.error("Audio playback error:", error);

        audioRef.current = null;
        playingRef.current = -1;

        setPlaying(-1);
        setPaused(false);
      }
    }
  }

  // Restart audio from the beginning.
  async function replay(i) {
    const audioUrl = urlsRef.current[i];

    if (!audioUrl) return;

    const requestId = ++requestRef.current;

    stopAudio();

    const audio = new Audio(audioUrl);

    audioRef.current = audio;
    playingRef.current = i;

    setPlaying(i);
    setPaused(false);

    audio.onended = () => {
      if (requestId === requestRef.current) {
        audioRef.current = null;
        playingRef.current = -1;
        setPlaying(-1);
        setPaused(false);
      }
    };

    audio.onerror = () => {
      if (requestId === requestRef.current) {
        audioRef.current = null;
        playingRef.current = -1;
        setPlaying(-1);
        setPaused(false);
      }
    };

    try {
      await audio.play();
    } catch (error) {
      if (requestId === requestRef.current) {
        console.error("Replay failed:", error);

        audioRef.current = null;
        playingRef.current = -1;

        setPlaying(-1);
        setPaused(false);
      }
    }
  }

  const slots = [
    { key: "morning", label: "Morning", Icon: Sunrise },
    { key: "afternoon", label: "Afternoon", Icon: Sun },
    { key: "night", label: "Night", Icon: Moon }
  ];

  return (
    <main className="wrap plan">

      <button
        className="back"
        onClick={back}
        aria-label="Back to pharmacist check"
      >
        <ArrowRight
          size={21}
          style={{ transform: "rotate(180deg)" }}
        />
      </button>

      <header className="patient-header">

        <span className="patient-tag">
          <Pill size={16} />
          DAILY MEDICINE PLAN
        </span>

        <h1>Your medicine schedule</h1>

        <p className="sub">
          Follow your visual schedule and listen to your instructions.
        </p>

      </header>

      {meds.map((m, i) => (
        <section
          key={i}
          className="pcard"
          style={{
            borderColor: COLORS[i % 6]
          }}
        >

          <div className="medicine-heading">

            {m.photo ? (
              <img
                className="mphoto"
                src={m.photo}
                alt="Medicine"
                style={{
                  borderColor: COLORS[i % 6]
                }}
              />
            ) : (
              <div
                className="medicine-icon"
                style={{
                  background: COLORS[i % 6]
                }}
              >
                <Pill size={30} color="white" />
              </div>
            )}

            <div className="medicine-info">
              <h2>{m.name}</h2>
              <span>Medicine {i + 1}</span>
            </div>

            <div className="audio-controls">

              <button
                className={
                  "speak" +
                  (playing === i && !paused ? " on" : "")
                }
                onClick={() => play(m, i)}
                aria-label={
                  playing === i
                    ? paused
                      ? "Resume audio"
                      : "Pause audio"
                    : "Play audio"
                }
                title={
                  playing === i
                    ? paused
                      ? "Resume"
                      : "Pause"
                    : "Play"
                }
              >
                {playing === i && !paused ? (
                  <Pause size={23} />
                ) : (
                  <Volume2 size={23} />
                )}
              </button>

              {audioUrls[i] && (
                <button
                  className="replay-btn"
                  onClick={() => replay(i)}
                  aria-label="Replay from beginning"
                  title="Replay from beginning"
                >
                  <RotateCcw size={17} />
                  Replay
                </button>
              )}

            </div>

          </div>

          <div className="schedule-label">
            DAILY SCHEDULE
          </div>

          <div className="slots">

            {slots.map(({ key, label, Icon }) => (
              <div
                key={key}
                className={"slot" + (m[key] ? "" : " off")}
              >
                <Icon size={28} strokeWidth={1.8} />

                <span className="slot-label">
                  {label}
                </span>

                <div className="pill-illustrations">
                  {Array.from(
                    {
                      length: Math.min(
                        Math.max(0, Number(m[key]) || 0),
                        4
                      )
                    },
                    (_, j) => (
                      <span
                        key={j}
                        className="visual-pill"
                        style={{
                          background: COLORS[i % 6]
                        }}
                      />
                    )
                  )}
                </div>

                <span className="dose-count">
                  {m[key]} {Number(m[key]) === 1 ? "tablet" : "tablets"}
                </span>
              </div>
            ))}

          </div>

          {m.food !== "any" && (
            <div className="food-info">
              <Utensils size={21} />

              <span>
                {m.food === "before"
                  ? "Take before food"
                  : "Take after food"}
              </span>
            </div>
          )}

          <div className="duration">
            <span>Duration</span>
            <strong>{m.days} days</strong>
          </div>

          <div className="duration-dots">
            {Array.from(
              {
                length: Math.min(
                  Math.max(0, Number(m.days) || 0),
                  14
                )
              },
              (_, j) => (
                <span
                  key={j}
                  style={{
                    background: COLORS[i % 6]
                  }}
                />
              )
            )}
          </div>

        </section>
      ))}

      <div className="patient-footer">
        <ShieldCheck size={19} />

        <span>
          Visual instructions based on the reviewed plan.
        </span>
      </div>

    </main>
  );
}
