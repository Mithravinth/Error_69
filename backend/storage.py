"""
Firestore storage for DoseDost, grouped by doctor.

Each DOCTOR has ONE plan document, named after the doctor:

    plans/<id derived from the doctor's name>
        name:                 "Dr. Kumar"
        hospital:             "City Hospital"
        nextAppointmentDate:  "2026-12-30"   (deadline for finishing the medicines)
        notes:                "..."
        meds:                 [ {name, morning, afternoon, night, food,
                                 days, startDate, endDate, unclear}, ... ]
        createdAt / updatedAt

Saving again for the same doctor name updates that doctor's plan.

Endpoints:
    GET  /plans         list all doctor plans (soonest appointment first)
    POST /plans         save the doctors + medicines, one plan per doctor
    GET  /plans/{id}    open one doctor's plan
"""

import json
import os
import uuid
from typing import List

import firebase_admin
from fastapi import APIRouter, HTTPException
from firebase_admin import credentials, firestore
from pydantic import BaseModel

router = APIRouter()

COLLECTION = os.getenv("FIRESTORE_COLLECTION", "plans")

_db = None


def get_db():
    global _db

    if _db is not None:
        return _db

    if not firebase_admin._apps:
        raw_json = os.getenv("FIREBASE_CREDENTIALS_JSON")
        path = os.getenv("FIREBASE_CREDENTIALS_PATH", "serviceAccountKey.json")

        if raw_json:
            cred = credentials.Certificate(json.loads(raw_json))
        elif os.path.exists(path):
            cred = credentials.Certificate(path)
        else:
            raise HTTPException(
                500,
                "Firebase credentials missing. Set FIREBASE_CREDENTIALS_PATH "
                "in backend/.env"
            )

        firebase_admin.initialize_app(cred)

    _db = firestore.client()
    return _db


# --------------------------------------------------
# DATA MODELS (field names match the React app)
# --------------------------------------------------

class DoctorRecord(BaseModel):
    id: str
    name: str = ""
    hospital: str = ""
    nextAppointmentDate: str = ""
    notes: str = ""


class MedRecord(BaseModel):
    name: str = ""
    morning: int = 0
    afternoon: int = 0
    night: int = 0
    food: str = "any"
    days: int = 1
    startDate: str = ""
    endDate: str = ""
    doctorId: str = ""
    unclear: bool = False


class PlansIn(BaseModel):
    doctors: List[DoctorRecord] = []
    meds: List[MedRecord] = []


def to_dict(model, exclude=None):
    # Works with pydantic v2 and v1.
    if hasattr(model, "model_dump"):
        return model.model_dump(exclude=exclude)
    return model.dict(exclude=exclude)


def plan_id_for(doctor_name: str) -> str:
    """Same doctor name -> same document id, so saving again updates the plan."""
    normalised = " ".join(doctor_name.lower().split())
    return str(uuid.uuid5(uuid.NAMESPACE_DNS, "dosedost:" + normalised))


def check_id(value: str) -> str:
    try:
        return str(uuid.UUID(value))
    except (ValueError, AttributeError, TypeError):
        raise HTTPException(400, "Invalid plan id.")


# --------------------------------------------------
# ENDPOINTS
# --------------------------------------------------

@router.get("/plans")
def list_plans():
    try:
        docs = list(get_db().collection(COLLECTION).stream())
    except HTTPException:
        raise
    except Exception as e:
        raise HTTPException(502, f"Could not read from Firebase: {str(e)[:200]}")

    plans = []

    for doc in docs:
        data = doc.to_dict() or {}

        plans.append({
            "id": doc.id,
            "name": data.get("name") or "Unnamed doctor",
            "hospital": data.get("hospital", ""),
            "nextAppointmentDate": data.get("nextAppointmentDate", ""),
            "medCount": len(data.get("meds", [])),
        })

    # Soonest appointment (deadline) first; plans without a date go last.
    plans.sort(key=lambda p: (
        p["nextAppointmentDate"] or "9999-99-99",
        p["name"].lower()
    ))

    return plans


@router.post("/plans")
def save_plans(p: PlansIn):
    doctor_ids = {d.id for d in p.doctors}

    if not p.meds:
        raise HTTPException(400, "Add at least one medicine.")

    if any(m.doctorId not in doctor_ids for m in p.meds):
        raise HTTPException(
            400,
            "Every medicine needs a prescribing doctor."
        )

    saved = []

    try:
        collection = get_db().collection(COLLECTION)

        for doctor in p.doctors:
            name = " ".join(doctor.name.split())

            if not name:
                raise HTTPException(400, "Every doctor needs a name.")

            doctor_meds = [m for m in p.meds if m.doctorId == doctor.id]

            # A doctor with no medicines has no plan to store.
            if not doctor_meds:
                continue

            pid = plan_id_for(name)
            ref = collection.document(pid)

            data = {
                "name": name,
                "hospital": doctor.hospital,
                "nextAppointmentDate": doctor.nextAppointmentDate,
                "notes": doctor.notes,
                "meds": [to_dict(m, exclude={"doctorId"}) for m in doctor_meds],
                "updatedAt": firestore.SERVER_TIMESTAMP,
            }

            if not ref.get().exists:
                data["createdAt"] = firestore.SERVER_TIMESTAMP

            ref.set(data, merge=True)

            saved.append({"id": pid, "name": name})

    except HTTPException:
        raise
    except Exception as e:
        raise HTTPException(502, f"Could not save to Firebase: {str(e)[:200]}")

    return {"plans": saved}


@router.get("/plans/{pid}")
def get_plan(pid: str):
    pid = check_id(pid)

    try:
        snap = get_db().collection(COLLECTION).document(pid).get()
    except HTTPException:
        raise
    except Exception as e:
        raise HTTPException(502, f"Could not read from Firebase: {str(e)[:200]}")

    if not snap.exists:
        raise HTTPException(404, "Plan not found.")

    data = snap.to_dict() or {}

    return {
        "id": pid,
        "name": data.get("name", ""),
        "hospital": data.get("hospital", ""),
        "nextAppointmentDate": data.get("nextAppointmentDate", ""),
        "notes": data.get("notes", ""),
        "meds": data.get("meds", []),
    }