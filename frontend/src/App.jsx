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
  ShieldCheck,
  ChevronLeft,
  ChevronRight
} from "lucide-react";
import ChatBot from "./ChatBot.jsx";

const API_BASE =
  import.meta.env.VITE_API_BASE_URL || "/api";

const getTodayString = () => {
  const today = new Date();

  return [
    today.getFullYear(),
    String(today.getMonth() + 1).padStart(2, "0"),
    String(today.getDate()).padStart(2, "0")
  ].join("-");
};

function addDaysToDate(dateString, days) {
  const date = new Date(dateString + "T00:00:00");

  date.setDate(date.getDate() + days);

  return [
    date.getFullYear(),
    String(date.getMonth() + 1).padStart(2, "0"),
    String(date.getDate()).padStart(2, "0")
  ].join("-");
}

function calculateDays(startDate, endDate) {
  if (!startDate || !endDate) return 0;

  const start = new Date(startDate + "T00:00:00");
  const end = new Date(endDate + "T00:00:00");

  return Math.round((end - start) / 86400000) + 1;
}

const SAMPLE = [
  {
    name: "Paracetamol 500 mg",
    morning: 1,
    afternoon: 0,
    night: 1,
    food: "after",
    days: 5,
    startDate: getTodayString(),
    endDate: addDaysToDate(getTodayString(), 4)
  },
  {
    name: "Amoxicillin 250 mg",
    morning: 1,
    afternoon: 1,
    night: 1,
    food: "before",
    days: 7,
    startDate: getTodayString(),
    endDate: addDaysToDate(getTodayString(), 6)
  }
];

const COLORS = [
  "#72B7A1", // Sage green
  "#82A9D6", // Soft blue
  "#D6A5C9", // Dusty lavender
  "#E5B96F", // Soft golden yellow
  "#83B8C4", // Muted teal
  "#B5A2D8"  // Soft purple
];

const NAMES = [
  "Sage",
  "Blue",
  "Lavender",
  "Gold",
  "Teal",
  "Purple"
];

const SHAPES = [
  "50%",
  "8px",
  "50% 50% 0 50%",
  "50% 0",
  "0",
  "30% 70% 70% 30%"
];

// Default reminder time for each daily slot.
const DEFAULT_REMINDER_TIMES = {
  morning: "08:00",
  afternoon: "13:00",
  night: "20:00"
};

const blank = () => ({
  name: "",
  morning: 0,
  afternoon: 0,
  night: 0,
  food: "any",
  days: 1,
  startDate: getTodayString(),
  endDate: "",
  doctorId: ""
});

function pickPhoto(file, cb) {
  if (!file) return;
  const r = new FileReader();
  r.onload = () => cb(r.result);
  r.readAsDataURL(file);
}

export default function App() {
  const [step, setStep] = useState("upload");
  const [meds, setMeds] = useState([]);
  const [doctors, setDoctors] = useState([]);
  const [doctorDraft, setDoctorDraft] = useState({
    name: "",
    hospital: "",
    nextAppointmentDate: "",
    notes: ""
  });
  const [busy, setBusy] = useState(false);
  const [saving, setSaving] = useState(false);
  const [err, setErr] = useState("");
  const [lang, setLang] = useState("ta");
  const [preview, setPreview] = useState("");
  const [plans, setPlans] = useState([]);
  const [plansError, setPlansError] = useState("");
  const file = useRef(null);

  // ------------------------------------------------------------
  // SAVED DOCTOR PLANS (Firebase, through the backend)
  // ------------------------------------------------------------

  async function loadPlans() {
    setPlansError("");

    try {
      const r = await fetch(`${API_BASE}/plans`);

      if (!r.ok) throw new Error("Could not load saved plans.");

      setPlans(await r.json());
    } catch (e) {
      setPlansError(e.message);
    }
  }

  // Refresh the list whenever the home screen is shown.
  useEffect(() => {
    if (step === "upload") loadPlans();
  }, [step]);

  // Open one doctor's saved plan in the pharmacist check screen.
  async function openPlan(id) {
    setBusy(true);
    setErr("");

    try {
      const r = await fetch(`${API_BASE}/plans/${id}`);

      if (!r.ok) {
        const body = await r.json().catch(() => ({}));
        throw new Error(
          typeof body.detail === "string"
            ? body.detail
            : "Could not open this plan."
        );
      }

      const data = await r.json();

      setDoctors([
        {
          id: data.id,
          name: data.name,
          hospital: data.hospital || "",
          nextAppointmentDate: data.nextAppointmentDate || "",
          notes: data.notes || ""
        }
      ]);

      setMeds(
        (data.meds || []).map(m => ({ ...m, doctorId: data.id }))
      );

      setStep("review");
    } catch (e) {
      setErr(e.message);
    }

    setBusy(false);
  }

  // Save every doctor's medicines as that doctor's plan.
  async function savePlans() {
    const payload = {
      doctors,
      // Photos are left out: Firestore documents are limited to about 1 MB.
      meds: meds.map(({ photo, ...rest }) => {
        const startDate = rest.startDate || getTodayString();

        return {
          ...rest,
          startDate,
          endDate:
            rest.endDate ||
            addDaysToDate(
              startDate,
              Math.max(0, Number(rest.days || 1) - 1)
            ),
          doctorId: rest.doctorId || ""
        };
      })
    };

    const r = await fetch(`${API_BASE}/plans`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload)
    });

    if (!r.ok) {
      const body = await r.json().catch(() => ({}));
      throw new Error(
        typeof body.detail === "string"
          ? body.detail
          : "Could not save the plan."
      );
    }
  }

  // ------------------------------------------------------------
  // DOCTORS
  // ------------------------------------------------------------

  function addDoctor() {
    if (
      !doctorDraft.name.trim() ||
      !doctorDraft.nextAppointmentDate
    ) {
      setErr("Enter the doctor's name and appointment date.");
      return;
    }

    const doctor = {
      ...doctorDraft,
      id: crypto.randomUUID()
    };

    setDoctors(previous => [...previous, doctor]);

    setDoctorDraft({
      name: "",
      hospital: "",
      nextAppointmentDate: "",
      notes: ""
    });

    setErr("");
  }

  function updateDoctor(id, field, value) {
    setDoctors(previous =>
      previous.map(doctor =>
        doctor.id === id
          ? { ...doctor, [field]: value }
          : doctor
      )
    );
  }

  async function readPhoto() {
    const f = file.current?.files?.[0];
    if (!f) return setErr("Choose or take a photo of the prescription first.");
    setBusy(true); setErr("");
    try {
      const fd = new FormData(); fd.append("file", f);
      const r = await fetch(`${API_BASE}/extract`, { method: "POST", body: fd });
      if (!r.ok) throw new Error((await r.json()).detail || "Request failed");
      setMeds(await r.json()); setDoctors([]); setStep("review");
    } catch (e) { setErr(e.message); }
    setBusy(false);
  }

  const edit = (i, k, v) => setMeds(m => m.map((x, j) => (j === i ? { ...x, [k]: v } : x)));

  // When the number of days changes, keep the end date in step with it.
  const editDays = (i, value) =>
    setMeds(m =>
      m.map((x, j) => {
        if (j !== i) return x;

        const startDate = x.startDate || getTodayString();

        return {
          ...x,
          days: value,
          startDate,
          endDate: addDaysToDate(
            startDate,
            Math.max(0, Number(value || 1) - 1)
          )
        };
      })
    );

  // ------------------------------------------------------------
  // HOME SCREEN
  // ------------------------------------------------------------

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
      <button className="ghost" onClick={() => { setMeds(SAMPLE); setDoctors([]); setStep("review"); }}>Use sample prescription</button>

      {/* SAVED DOCTOR PLANS */}
      <section className="saved-plans">

        <h2>Saved doctor plans</h2>

        {plansError && <p className="err">{plansError}</p>}

        {!plansError && plans.length === 0 && (
          <p className="sub">
            No saved plans yet. Plans appear here, one per doctor, after you approve a prescription.
          </p>
        )}

        <div className="plan-list">
          {plans.map(plan => (
            <button
              key={plan.id}
              className="plan-item"
              onClick={() => openPlan(plan.id)}
              disabled={busy}
            >
              <Pill size={22} />

              <span className="plan-text">
                <strong>{plan.name}</strong>

                <small>
                  {[
                    plan.hospital,
                    plan.nextAppointmentDate
                      ? `Next appointment: ${plan.nextAppointmentDate}`
                      : "",
                    `${plan.medCount} ${plan.medCount === 1 ? "medicine" : "medicines"}`
                  ]
                    .filter(Boolean)
                    .join(" · ")}
                </small>
              </span>

              <ChevronRight size={20} />
            </button>
          ))}
        </div>

      </section>

      {/* MEDICINE ASSISTANT (floating circle) */}
      <ChatBot />
    </main>
  );

  // ------------------------------------------------------------
  // PHARMACIST CHECK
  // ------------------------------------------------------------

  if (step === "review") return (
    <main className="wrap">
      <h1>Pharmacist check</h1>
      <p className="sub">Fix anything wrong. Rows marked in red were hard to read.</p>

      {/* DOCTOR APPOINTMENT MANAGEMENT */}
      <section className="card doctor-card">

        <h2>Doctor appointments</h2>

        <p className="sub">
          Add the prescribing doctors and their next appointment dates.
          Each medicine must finish before its doctor's appointment.
        </p>

        <div className="grid">

          <label>
            Doctor name

            <input
              className="name"
              placeholder="e.g. Dr. Kumar"
              value={doctorDraft.name}
              onChange={e =>
                setDoctorDraft({
                  ...doctorDraft,
                  name: e.target.value
                })
              }
            />
          </label>

          <label>
            Hospital / Clinic

            <input
              className="name"
              placeholder="Hospital name"
              value={doctorDraft.hospital}
              onChange={e =>
                setDoctorDraft({
                  ...doctorDraft,
                  hospital: e.target.value
                })
              }
            />
          </label>

          <label>
            Next appointment

            <input
              type="date"
              min={getTodayString()}
              value={doctorDraft.nextAppointmentDate}
              onChange={e =>
                setDoctorDraft({
                  ...doctorDraft,
                  nextAppointmentDate: e.target.value
                })
              }
            />
          </label>

          <label>
            Appointment notes

            <input
              className="name"
              placeholder="Optional notes"
              value={doctorDraft.notes}
              onChange={e =>
                setDoctorDraft({
                  ...doctorDraft,
                  notes: e.target.value
                })
              }
            />
          </label>

        </div>

        <button className="go" onClick={addDoctor}>
          Add doctor appointment
        </button>

        {doctors.map(doctor => (

          <div className="doctor-record" key={doctor.id}>

            <strong>{doctor.name}</strong>

            <p>{doctor.hospital}</p>

            <label>
              Next appointment

              <input
                type="date"
                value={doctor.nextAppointmentDate}
                onChange={e =>
                  updateDoctor(
                    doctor.id,
                    "nextAppointmentDate",
                    e.target.value
                  )
                }
              />
            </label>

          </div>

        ))}

      </section>

      {meds.map((m, i) => {
        const prescribingDoctor = doctors.find(
          d => d.id === m.doctorId
        );

        return (
          <section key={i} className={"card" + (m.unclear ? " warn" : "")}>
            <input className="name" value={m.name} placeholder="Medicine name" onChange={e => edit(i, "name", e.target.value)} />
            <div className="grid">
              {[["morning", "Morning"], ["afternoon", "Afternoon"], ["night", "Night"]].map(([k, l]) => (
                <label key={k}>{l}<input type="number" min="0" max="4" value={m[k]} onChange={e => edit(i, k, +e.target.value)} /></label>
              ))}
              <label>Days<input type="number" min="1" max="30" value={m.days} onChange={e => editDays(i, +e.target.value)} /></label>
              <label>
                Prescribing Doctor

                <select
                  value={m.doctorId || ""}
                  onChange={e =>
                    edit(i, "doctorId", e.target.value)
                  }
                >
                  <option value="">Select doctor</option>

                  {doctors.map(doctor => (
                    <option key={doctor.id} value={doctor.id}>
                      {doctor.name}
                    </option>
                  ))}
                </select>
              </label>
              <label>Food
                <select value={m.food} onChange={e => edit(i, "food", e.target.value)}>
                  <option value="before">Before food</option><option value="after">After food</option><option value="any">Any time</option>
                </select></label>
            </div>
            <label className="photo">Photo of the medicine
              <input type="file" accept="image/*" onChange={e => pickPhoto(e.target.files[0], d => edit(i, "photo", d))} />
            </label>
            {m.photo && <img className="thumb" src={m.photo} alt="Medicine" />}
            {prescribingDoctor?.nextAppointmentDate && (
              <p className="sub">
                Next doctor appointment:{" "}
                {prescribingDoctor.nextAppointmentDate}
              </p>
            )}
            <button className="ghost" onClick={() => setMeds(meds.filter((_, j) => j !== i))}>Remove</button>
          </section>
        );
      })}

      <button className="ghost" onClick={() => setMeds([...meds, blank()])}>Add medicine</button>

      {err && <p className="err">{err}</p>}

      <div className="row">
        <button className="ghost" onClick={() => { setErr(""); setStep("upload"); }}>Back</button>
        <select value={lang} onChange={e => setLang(e.target.value)}>
          <option value="ta">Voice: Tamil</option><option value="en">Voice: English</option></select>
        <button
          className="go"
          disabled={saving}
          onClick={async () => {
            if (meds.length === 0) {
              setErr("Add at least one medicine.");
              return;
            }

            if (meds.some(medicine => !medicine.doctorId)) {
              setErr("Select the prescribing doctor for every medicine.");
              return;
            }

            const invalidDates = meds.some(medicine => {
              const startDate = medicine.startDate || getTodayString();

              const endDate =
                medicine.endDate ||
                addDaysToDate(
                  startDate,
                  Math.max(0, Number(medicine.days || 1) - 1)
                );

              const doctor = doctors.find(
                d => d.id === medicine.doctorId
              );

              if (endDate < startDate) return true;

              // The doctor's next appointment is the deadline.
              if (
                doctor?.nextAppointmentDate &&
                endDate >= doctor.nextAppointmentDate
              ) {
                return true;
              }

              return false;
            });

            if (invalidDates) {
              setErr(
                "Each medicine must finish before its doctor's next appointment. Please correct the days or the appointment date."
              );
              return;
            }

            setErr("");

            try {
              setSaving(true);
              await savePlans();
              setStep("legend");
            } catch (e) {
              setErr("Could not save: " + e.message);
            } finally {
              setSaving(false);
            }
          }}
        >
          {saving ? "Saving…" : "Approve"}
        </button>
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

  return (
    <Plan
      meds={meds}
      doctors={doctors}
      lang={lang}
      planKey={
        doctors
          .map(d => d.name.trim().toLowerCase())
          .sort()
          .join("|") || "plan"
      }
      back={() => setStep("review")}
    />
  );
}


// Patient screen with visual medicine schedule and audio controls.

function Plan({ meds, doctors, lang, planKey, back }) {
  const [playing, setPlaying] = useState(-1);
  const [paused, setPaused] = useState(false);
  const [audioUrls, setAudioUrls] = useState({});

  // Individual medicine course dates
  const [courseDates, setCourseDates] = useState(() =>
    meds.map(m => ({
      startDate: m.startDate || getTodayString(),
      endDate: m.endDate ||
        addDaysToDate(
          m.startDate || getTodayString(),
          Math.max(0, Number(m.days || 1) - 1)
        )
    }))
  );

  const [calendarMonth, setCalendarMonth] = useState(
    new Date(new Date().getFullYear(), new Date().getMonth(), 1)
  );

  const audioRef = useRef(null);
  const playingRef = useRef(-1);
  const requestRef = useRef(0);
  const urlsRef = useRef({});

  // Reminder settings are stored per doctor plan, so different plans
  // never overwrite each other's reminder times.
  const reminderStorageKey = `dosedost-reminders-${planKey}`;

  function getDoctorForMedicine(medicine) {
    return doctors.find(
      doctor => doctor.id === medicine.doctorId
    );
  }

  // Returns a warning message, or "" when the dates are acceptable.
  function validateMedicineDates(index, course) {
    const medicine = meds[index];

    if (!medicine?.doctorId || !course) return "";

    const doctor = doctors.find(
      d => d.id === medicine.doctorId
    );

    if (!doctor?.nextAppointmentDate) return "";

    if (
      course.endDate &&
      course.endDate >= doctor.nextAppointmentDate
    ) {
      return `Check: ${medicine.name} should finish before the next appointment with ${doctor.name} (${doctor.nextAppointmentDate}).`;
    }

    return "";
  }

  // Update a medicine's course dates
  function updateCourseDate(index, field, value) {
    setCourseDates(previous =>
      previous.map((course, i) =>
        i === index
          ? { ...course, [field]: value }
          : course
      )
    );
  }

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

  // ------------------------------------------------------------------
  // MEDICINE REMINDERS (per-medicine times)
  // All hooks must stay above the component's return statement.
  // ------------------------------------------------------------------

  const [reminderConfig, setReminderConfig] = useState(() => {
    const fallback = {
      enabled: false,
      times: {}
    };

    try {
      const saved = JSON.parse(
        localStorage.getItem(reminderStorageKey)
      );

      return saved
        ? { ...fallback, ...saved, times: saved.times || {} }
        : fallback;
    } catch {
      return fallback;
    }
  });

  const [reminderAlert, setReminderAlert] = useState(null);

  // Save reminder settings locally
  useEffect(() => {
    try {
      localStorage.setItem(
        reminderStorageKey,
        JSON.stringify(reminderConfig)
      );
    } catch (error) {
      console.error("Could not save reminder settings:", error);
    }
  }, [reminderConfig, reminderStorageKey]);

  // Update a medicine's reminder time
  function updateReminderTime(index, slot, value) {
    setReminderConfig(previous => ({
      ...previous,
      times: {
        ...previous.times,
        [index]: {
          ...(previous.times[index] || {}),
          [slot]: value
        }
      }
    }));
  }

  // Enable browser notifications and reminders
  async function enableReminders() {
    if (!("Notification" in window)) {
      alert("Your browser does not support notifications.");
      return;
    }

    const permission = await Notification.requestPermission();

    if (permission !== "granted") {
      alert(
        "Please allow notifications in your browser settings."
      );
      return;
    }

    setReminderConfig(previous => ({
      ...previous,
      enabled: true
    }));
  }

  function disableReminders() {
    setReminderConfig(previous => ({
      ...previous,
      enabled: false
    }));

    setReminderAlert(null);
  }

  // Check medicine schedules every 15 seconds
  useEffect(() => {
    if (!reminderConfig.enabled) {
      return;
    }

    function checkReminders() {
      const now = new Date();

      const todayString = [
        now.getFullYear(),
        String(now.getMonth() + 1).padStart(2, "0"),
        String(now.getDate()).padStart(2, "0")
      ].join("-");

      const currentTime = [
        String(now.getHours()).padStart(2, "0"),
        String(now.getMinutes()).padStart(2, "0")
      ].join(":");

      meds.forEach((medicine, index) => {
        const course = courseDates[index];

        if (!course?.startDate || !course?.endDate) {
          return;
        }

        if (
          todayString < course.startDate ||
          todayString > course.endDate
        ) {
          return;
        }

        const times = reminderConfig.times[index] || {};

        ["morning", "afternoon", "night"].forEach(slot => {
          if (Number(medicine[slot]) <= 0) return;

          const reminderTime =
            times[slot] || DEFAULT_REMINDER_TIMES[slot];

          if (reminderTime !== currentTime) {
            return;
          }

          const firedKey =
            `dosedost-fired-${planKey}-${todayString}-${index}-${slot}`;

          try {
            if (localStorage.getItem(firedKey)) return;

            // Mark as fired before displaying the notification
            localStorage.setItem(firedKey, "true");
          } catch (error) {
            console.error("Reminder storage error:", error);
          }

          setReminderAlert({
            index,
            slot,
            medicineName: medicine.name
          });

          if (
            typeof Notification !== "undefined" &&
            Notification.permission === "granted"
          ) {
            const notification = new Notification(
              "DoseDost Medicine Reminder",
              {
                body:
                  `${medicine.name}: ${slot} dose is due. ` +
                  "Open DoseDost to hear your voice instructions.",
                tag: firedKey
              }
            );

            notification.onclick = () => {
              window.focus();
              setReminderAlert({
                index,
                slot,
                medicineName: medicine.name
              });
            };
          }
        });
      });
    }

    checkReminders();

    const timer = setInterval(checkReminders, 15000);

    return () => clearInterval(timer);

  }, [reminderConfig, meds, courseDates, planKey]);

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

  // Calendar calculations
  const year = calendarMonth.getFullYear();
  const month = calendarMonth.getMonth();

  const firstDay = new Date(year, month, 1).getDay();
  const daysInMonth = new Date(year, month + 1, 0).getDate();

  const today = new Date();

  const monthName = calendarMonth.toLocaleString("default", {
    month: "long"
  });

  // Find medicines scheduled on a particular calendar date.
  function getMedicinesForDate(day) {

    const calendarDate = [
      year,
      String(month + 1).padStart(2, "0"),
      String(day).padStart(2, "0")
    ].join("-");

    return meds
      .map((medicine, index) => {

        const course = courseDates[index];

        if (!course?.startDate || !course?.endDate) {
          return null;
        }

        const hasDose =
          Number(medicine.morning) > 0 ||
          Number(medicine.afternoon) > 0 ||
          Number(medicine.night) > 0;

        const isValidRange =
          course.endDate >= course.startDate;

        const isWithinCourse =
          calendarDate >= course.startDate &&
          calendarDate <= course.endDate;

        return (
          hasDose &&
          isValidRange &&
          isWithinCourse
        )
          ? { ...medicine, index }
          : null;

      })
      .filter(Boolean);
  }

  // Find doctor appointments for a calendar date.
  function getAppointmentsForDate(day) {

    const calendarDate = [
      year,
      String(month + 1).padStart(2, "0"),
      String(day).padStart(2, "0")
    ].join("-");

    return doctors.filter(
      doctor =>
        doctor.nextAppointmentDate === calendarDate
    );
  }

  const calendarCells = [
    ...Array(firstDay).fill(null),
    ...Array.from({ length: daysInMonth }, (_, i) => i + 1)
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

              {getDoctorForMedicine(m) && (
                <div className="doctor-info">
                  <strong>
                    Prescribed by: {getDoctorForMedicine(m).name}
                  </strong>

                  <span>
                    {getDoctorForMedicine(m).hospital}
                  </span>

                  <span>
                    Next appointment:{" "}
                    {getDoctorForMedicine(m).nextAppointmentDate}
                  </span>
                </div>
              )}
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

          {/* MEDICINE COURSE DATE SELECTION */}
          <div className="course-dates">

            <h3>Medicine course dates</h3>

            <div className="grid">

              <label>
                Start date

                <input
                  type="date"
                  value={courseDates[i]?.startDate || ""}
                  onChange={e =>
                    updateCourseDate(i, "startDate", e.target.value)
                  }
                />
              </label>

              <label>
                End date

                <input
                  type="date"
                  min={courseDates[i]?.startDate || ""}
                  value={courseDates[i]?.endDate || ""}
                  onChange={e =>
                    updateCourseDate(i, "endDate", e.target.value)
                  }
                />
              </label>

            </div>

            {courseDates[i]?.startDate &&
             courseDates[i]?.endDate &&
             courseDates[i].endDate >= courseDates[i].startDate && (

              <p className="course-duration">
                Total course duration:{" "}
                <strong>
                  {calculateDays(
                    courseDates[i].startDate,
                    courseDates[i].endDate
                  )} days
                </strong>
              </p>

            )}

            {courseDates[i]?.startDate &&
             courseDates[i]?.endDate &&
             courseDates[i].endDate < courseDates[i].startDate && (

              <p className="err">
                End date cannot be earlier than start date.
              </p>

            )}

            {validateMedicineDates(i, courseDates[i]) && (
              <p className="err">
                {validateMedicineDates(i, courseDates[i])}
              </p>
            )}

          </div>

          <div className="duration">
            <span>Duration</span>

            <strong>
              {courseDates[i]?.startDate &&
               courseDates[i]?.endDate >= courseDates[i]?.startDate
                ? `${calculateDays(
                    courseDates[i].startDate,
                    courseDates[i].endDate
                  )} days`
                : "Select valid dates"}
            </strong>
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

      <div className="reminder-calendar-layout">

        {/* MEDICINE REMINDERS */}
        <section className="card reminder-card">

          <h2>Medicine reminders</h2>

          <p className="sub">
            Set individual reminder times for each medicine.
          </p>

          {meds.map((medicine, index) => (

            <div className="reminder-medicine" key={index}>

              <h3>{medicine.name}</h3>

              {slots.map(({ key, label, Icon }) => {

                if (Number(medicine[key]) <= 0) return null;

                return (
                  <div className="reminder-row" key={key}>

                    <div>
                      <Icon size={22} />
                      <strong>{label}</strong>
                    </div>

                    <input
                      type="time"
                      value={
                        reminderConfig.times[index]?.[key] ||
                        DEFAULT_REMINDER_TIMES[key]
                      }
                      onChange={e =>
                        updateReminderTime(
                          index,
                          key,
                          e.target.value
                        )
                      }
                    />

                  </div>
                );
              })}

            </div>
          ))}

          {!reminderConfig.enabled ? (

            <button className="go" onClick={enableReminders}>
              Enable medicine reminders
            </button>

          ) : (

            <button className="ghost" onClick={disableReminders}>
              Disable medicine reminders
            </button>

          )}

          <p className="sub">
            Browser reminders only work while DoseDost stays open.
          </p>

          {reminderAlert && (
            <p className="err">
              {`Reminder due: ${reminderAlert.medicineName} — ${reminderAlert.slot}`}
            </p>
          )}

        </section>


        {/* MONTHLY MEDICINE CALENDAR */}
        <section className="card calendar-card">

          <div className="calendar-header">

            <button
              className="calendar-nav"
              onClick={() =>
                setCalendarMonth(
                  new Date(year, month - 1, 1)
                )
              }
              aria-label="Previous month"
            >
              <ChevronLeft size={20} />
            </button>

            <div>
              <h2>{monthName}</h2>
              <span>{year}</span>
            </div>

            <button
              className="calendar-nav"
              onClick={() =>
                setCalendarMonth(
                  new Date(year, month + 1, 1)
                )
              }
              aria-label="Next month"
            >
              <ChevronRight size={20} />
            </button>

          </div>


          <div className="calendar-grid calendar-weekdays">

            {["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"].map(day => (
              <span key={day}>{day}</span>
            ))}

          </div>


          <div className="calendar-grid calendar-days">

            {calendarCells.map((day, index) => {

              if (!day) {
                return <div key={`empty-${index}`} />;
              }

              const dateMedicines = getMedicinesForDate(day);
              const dateAppointments = getAppointmentsForDate(day);

              const isToday =
                day === today.getDate() &&
                month === today.getMonth() &&
                year === today.getFullYear();

              return (

                <div
                  key={day}
                  className={
                    "calendar-day" +
                    (isToday ? " today" : "") +
                    (dateMedicines.length ? " has-medicine" : "") +
                    (dateAppointments.length ? " has-appointment" : "")
                  }
                  title={[
                    ...dateMedicines.map(m => m.name),
                    ...dateAppointments.map(d => `Appointment: ${d.name}`)
                  ].join(", ")}
                >

                  <span className="calendar-date">
                    {day}
                  </span>

                  <div className="calendar-dots">

                    {dateMedicines.map(m => (
                      <span
                        key={m.index}
                        style={{
                          background: COLORS[m.index % COLORS.length]
                        }}
                      />
                    ))}

                    {dateAppointments.map(doctor => (
                      <span
                        key={doctor.id}
                        className="appointment-dot"
                        title={`Appointment: ${doctor.name}`}
                      />
                    ))}

                  </div>

                </div>

              );

            })}

          </div>


          <div className="calendar-legend">

            {meds.map((m, i) => (
              <div key={i} className="calendar-legend-item">

                <span
                  className="calendar-legend-color"
                  style={{
                    background: COLORS[i % COLORS.length]
                  }}
                />

                <span>{m.name || `Medicine ${i + 1}`}</span>

              </div>
            ))}

            {doctors.map(doctor => (
              <div
                key={doctor.id}
                className="calendar-legend-item"
              >

                <span className="appointment-legend-color" />

                <span>
                  Appointment — {doctor.name}
                </span>

              </div>
            ))}

          </div>


          <p className="calendar-note">
            <span className="today-indicator" />
            Today's date
          </p>

        </section>

      </div>


      {/* EXISTING PATIENT FOOTER */}
      <div className="patient-footer">

        <ShieldCheck size={19} />

        <span>
          Visual instructions based on the reviewed plan.
        </span>

      </div>

    </main>
  );
}