import { useState, useRef } from "react";

const SAMPLE = [
  { name: "Paracetamol 500 mg", morning: 1, afternoon: 0, night: 1, food: "after", days: 5 },
  { name: "Amoxicillin 250 mg", morning: 1, afternoon: 1, night: 1, food: "before", days: 7 },
];
const COLORS = ["#e63946", "#2e9e4f", "#f4a100", "#3a5bd9", "#8e44ad", "#8d5524"];
const NAMES = ["Red", "Green", "Yellow", "Blue", "Purple", "Brown"];
const SHAPES = ["50%", "8px", "50% 50% 0 50%", "50% 0", "0", "30% 70% 70% 30%"];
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
      const r = await fetch("/api/extract", { method: "POST", body: fd });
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

// Patient screen: pictures, colours and voice only. No letters or digits.
function Plan({ meds, lang, back }) {
  const [playing, setPlaying] = useState(-1);
  async function play(m, i) {
    setPlaying(i);
    const { photo, ...rest } = m;
    try {
      const r = await fetch("/api/speak", { method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ ...m, n: i + 1, lang }) });
      if (!r.ok) throw 0;
      const a = new Audio(URL.createObjectURL(await r.blob()));
      a.onended = () => setPlaying(-1); await a.play();
    } catch { setPlaying(-1); }
  }
  const slots = [["morning", "🌅"], ["afternoon", "☀️"], ["night", "🌙"]];
  return (
    <main className="wrap plan">
      <button className="back" onClick={back} aria-label="Back to pharmacist check">←</button>
      {meds.map((m, i) => (
        <section key={i} className="pcard" style={{ borderColor: COLORS[i % 6] }}>
          {m.photo
  ? <img className="mphoto" src={m.photo} alt="" style={{ borderColor: COLORS[i % 6] }} />
  : <div className="badge" style={{ background: COLORS[i % 6], borderRadius: SHAPES[i % 6] }} />}
          <div className="slots">
            {slots.map(([k, icon]) => (
              <div key={k} className={"slot" + (m[k] ? "" : " off")}>
                <span className="ico">{icon}</span>
                <span className="pills">{Array.from({ length: m[k] }, (_, j) => <i key={j} style={{ background: COLORS[i % 6] }} />)}</span>
              </div>
            ))}
          </div>
          {m.food !== "any" && <div className="food">{m.food === "before" ? "💊➜🍽️" : "🍽️➜💊"}</div>}
          <div className="days">{Array.from({ length: Math.min(m.days, 14) }, (_, j) => <b key={j} style={{ background: COLORS[i % 6] }} />)}</div>
          <button className={"speak" + (playing === i ? " on" : "")} onClick={() => play(m, i)} aria-label="Play voice instructions">🔊</button>
        </section>
      ))}
    </main>
  );
}
