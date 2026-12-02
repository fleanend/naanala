"""FastAPI wiring, HTTP routes, and frontend hosting."""

import asyncio
import os
import random
from contextlib import asynccontextmanager, contextmanager, suppress
from hmac import digest
from pathlib import Path
from typing import Literal

from fastapi import FastAPI, HTTPException, Request
from fastapi.exceptions import RequestValidationError
from fastapi.exception_handlers import request_validation_exception_handler
from fastapi.responses import FileResponse, JSONResponse
from fastapi.staticfiles import StaticFiles
from psycopg import connect
from psycopg.rows import dict_row

from .auth import check_database, database, open_database, require_account, session_hash
from .auth import router as auth_router
from .dataset import BROWSER_AUDIO_ROOT, load_dataset
from .exercises.aspiration import eligible_aspiration_examples, make_aspiration_exercise
from .exercises.consonant_contrast import enabled_consonants, make_consonant_contrast
from .exercises.nasality import eligible_nasality_examples, make_nasality_exercise
from .exercises.pitch import eligible_pitch_examples, make_pitch_exercise
from .exercises.vowel_length import make_length_exercise
from .public_health import poll_public_health
from .schemas import (
    AspirationExercise,
    AspirationSyllableSettings,
    ConsonantContrastSettings,
    ConsonantContrastExercise,
    FreeExercise,
    NasalSyllableExercise,
    NasalSyllableSettings,
    PitchSyllableExercise,
    PitchSyllableSettings,
    SyllableSession,
    SyllableSessionSettings,
    VowelLengthExercise,
    VowelLengthSettings,
)

WEB = Path(__file__).resolve().parent.parent / "web"


@asynccontextmanager
async def lifespan(app: FastAPI):
    app.state.dataset = load_dataset()
    database_url = os.environ.get("DATABASE_URL")
    app.state.secure_auth_cookie = os.environ.get("AUTH_SECURE_COOKIE") == "1"
    on_render = os.environ.get("RENDER") == "true"
    if on_render:
        if not database_url:
            raise RuntimeError("DATABASE_URL must be configured on Render.")
        app.state.secure_auth_cookie = True
    pool = open_database(database_url) if database_url else None
    app.state.auth_db = pool
    public_health_task = asyncio.create_task(poll_public_health()) if on_render else None
    try:
        yield
    finally:
        if public_health_task is not None:
            public_health_task.cancel()
            with suppress(asyncio.CancelledError):
                await public_health_task
        if pool is not None:
            pool.close()

app = FastAPI(title="Naanala API", lifespan=lifespan)
app.include_router(auth_router)


@contextmanager
def postgres_admin_connection(request: Request):
    if not session_hash(request) or request.app.state.auth_db is None:
        raise HTTPException(401, "Sign in on Naanala, then reopen the dashboard.")
    with database(request).connection(timeout=3) as conn:
        account = require_account(conn, request)
        admin_id = os.environ.get("POSTGRES_ADMIN_ACCOUNT_ID")
        if account["username"].lower() != "fleanend" or str(account["id"]) != admin_id:
            raise HTTPException(403, "The Postgres dashboard is restricted to the configured administrator.")
    with connect(os.environ["DATABASE_URL"], connect_timeout=3, row_factory=dict_row) as conn:
        conn.read_only = True
        with conn.transaction(force_rollback=True):
            conn.execute("SET LOCAL statement_timeout = '3s'")
            yield conn


def postgres_console_token(request: Request) -> str:
    key = session_hash(request)
    return digest(key, b"naanala-postgres-console", "sha256").hex() if key else ""


# A local clone can run Naanala before initializing its dashboard submodule.
if (WEB.parent / "postgres_ui" / "__init__.py").is_file():
    from postgres_ui import create_router

    app.include_router(create_router(postgres_admin_connection, postgres_console_token))


@app.exception_handler(RequestValidationError)
async def validation_error(request: Request, exc: RequestValidationError):
    if request.url.path.startswith("/api/auth/"):
        return JSONResponse(
            {"detail": "Enter a valid username and password."}, status_code=422,
        )
    return await request_validation_exception_handler(request, exc)


@app.middleware("http")
async def refresh_frontend_assets(request, call_next):
    response = await call_next(request)
    if request.url.path in {"/api/me", "/api/me/settings", "/api/me/exercise-history", "/healthz"} or request.url.path.startswith("/api/auth/"):
        response.headers["Cache-Control"] = "no-store"
    if request.url.path == "/admin/postgres":
        response.headers["Cache-Control"] = "no-store"
        response.headers["Content-Security-Policy"] = (
            "default-src 'none'; style-src 'self' 'unsafe-inline'; form-action 'self'; frame-ancestors 'none'; base-uri 'none'"
        )
        response.headers["Referrer-Policy"] = "no-referrer"
    # Local development assets must not keep an old API contract in the browser.
    if request.url.path == "/" or request.url.path.endswith((".html", ".js", ".css")):
        response.headers["Cache-Control"] = "no-store"
    return response


@app.get("/healthz", include_in_schema=False)
def health(request: Request):
    pool = request.app.state.auth_db
    if pool is not None and not check_database(pool):
        raise HTTPException(503, "Authentication database is unavailable.")
    return {"status": "ok"}


@app.post("/api/tests/syllable-pitch/session", response_model=SyllableSession[PitchSyllableExercise])
def syllable_pitch_session(settings: PitchSyllableSettings, request: Request) -> SyllableSession[PitchSyllableExercise]:
    selected = eligible_pitch_examples(request.app.state.dataset.data, settings)
    if selected.empty:
        raise HTTPException(status_code=503, detail="No recordings available for these settings")
    count = min(settings.question_count, len(selected)) if settings.question_count is not None else len(selected)
    return SyllableSession[PitchSyllableExercise](
        exercises=[make_pitch_exercise(row, settings) for _, row in selected.sample(n=count).iterrows()],
        available_count=len(selected),
    )

@app.post("/api/tests/syllable-nasal/session", response_model=SyllableSession[NasalSyllableExercise])
def syllable_nasal_session(settings: NasalSyllableSettings, request: Request) -> SyllableSession[NasalSyllableExercise]:
    selected = eligible_nasality_examples(request.app.state.dataset.data, settings)
    if selected.empty:
        raise HTTPException(status_code=503, detail="No recordings available for these settings")
    count = min(settings.question_count, len(selected)) if settings.question_count is not None else len(selected)
    return SyllableSession[NasalSyllableExercise](
        exercises=[make_nasality_exercise(row, settings) for _, row in selected.sample(n=count).iterrows()],
        available_count=len(selected),
    )

@app.post("/api/tests/vowel-length/session", response_model=SyllableSession[VowelLengthExercise])
def vowel_length_session(settings: VowelLengthSettings, request: Request) -> SyllableSession[VowelLengthExercise]:
    exercises = [exercise for _, row in request.app.state.dataset.data.iterrows() if (exercise := make_length_exercise(row, settings, request.app.state.dataset.diphthongs)) is not None]
    if not exercises:
        raise HTTPException(status_code=503, detail="No recordings available for these vowel forms")
    available = len(exercises)
    random.shuffle(exercises)
    count = min(settings.question_count, available) if settings.question_count is not None else available
    return SyllableSession[VowelLengthExercise](exercises=exercises[:count], available_count=available)

@app.post("/api/tests/aspiration/session", response_model=SyllableSession[AspirationExercise])
def aspiration_session(settings: AspirationSyllableSettings, request: Request) -> SyllableSession[AspirationExercise]:
    selected = eligible_aspiration_examples(request.app.state.dataset.data, settings)
    if selected.empty:
        raise HTTPException(status_code=503, detail="No recordings available for these settings")
    count = min(settings.question_count, len(selected)) if settings.question_count is not None else len(selected)
    return SyllableSession[AspirationExercise](
        exercises=[make_aspiration_exercise(row, settings) for _, row in selected.sample(n=count).iterrows()],
        available_count=len(selected),
    )

@app.post("/api/tests/consonant-contrast/session", response_model=SyllableSession[ConsonantContrastExercise])
def consonant_contrast_session(
    settings: ConsonantContrastSettings, request: Request,
) -> SyllableSession[ConsonantContrastExercise]:
    consonants = enabled_consonants(settings)
    if len(consonants) < 2:
        raise HTTPException(422, "Select at least two consonants.")
    data = request.app.state.dataset.data
    exercises = [
        exercise for _, row in data.iterrows()
        if (exercise := make_consonant_contrast(row, consonants)) is not None
    ]
    if not exercises:
        raise HTTPException(503, "No recordings available for this Lateral and Palatal fricatives.")
    available = len(exercises)
    count = min(settings.question_count, available) if settings.question_count is not None else available
    return SyllableSession[ConsonantContrastExercise](
        exercises=random.sample(exercises, count),
        available_count=available,
    )


@app.post("/api/tests/dictation/session", response_model=SyllableSession[FreeExercise])
def dictation_session(
    settings: SyllableSessionSettings, request: Request,
) -> SyllableSession[FreeExercise]:
    data = request.app.state.dataset.data
    selected = data[data["word"].map(lambda word: isinstance(word, str) and bool(word.strip()))]
    if selected.empty:
        raise HTTPException(503, "No recordings available for dictation.")
    count = min(settings.question_count, len(selected)) if settings.question_count is not None else len(selected)
    return SyllableSession[FreeExercise](
        exercises=[
            FreeExercise(
                example_id=str(index),
                word=row["word"],
                audio_id=Path(row["local_path"].replace(chr(92), "/")).stem,
            )
            for index, row in selected.sample(n=count).iterrows()
        ],
        available_count=len(selected),
    )


@app.get("/api/audio/{audio_id}")
def recording(audio_id: str, request: Request, format: Literal["ogg", "mp3"] = "ogg") -> FileResponse:
    # Look up an opaque ID, never turn user input into a filesystem path.
    path = request.app.state.dataset.audio_files.get(audio_id)
    if path is None or not path.is_file():
        raise HTTPException(status_code=404, detail="Recording not found")
    media_type = "audio/ogg"
    if format == "mp3":
        path = BROWSER_AUDIO_ROOT / (path.stem + ".mp3")
        if not path.is_file():
            raise HTTPException(status_code=404, detail="MP3 recording not found")
        media_type = "audio/mpeg"
    return FileResponse(path, media_type=media_type, headers={"Cache-Control": "public, max-age=3600"})


# Mount only the public frontend, after API routes. Legacy code and project files stay private.
app.mount("/", StaticFiles(directory=WEB, html=True), name="frontend")
