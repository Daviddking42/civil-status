import logging
import os
from contextlib import asynccontextmanager, closing
from datetime import date, datetime
from pathlib import Path
from uuid import UUID

import psycopg2
from fastapi import FastAPI, HTTPException
from fastapi.encoders import jsonable_encoder
from fastapi.exceptions import RequestValidationError
from fastapi.responses import JSONResponse
from pydantic import BaseModel, Field, field_validator
from psycopg2.extras import RealDictCursor

logger = logging.getLogger(__name__)
SCHEMA_SQL = (Path(__file__).resolve().parents[1] / "db" / "init.sql").read_text(encoding="utf-8")


class BirthCreate(BaseModel):
    given_name: str = Field(min_length=1, max_length=200)
    family_name: str = Field(min_length=1, max_length=200)
    date_of_birth: date
    place_of_birth: str = Field(min_length=1, max_length=200)

    @field_validator("given_name", "family_name", "place_of_birth", mode="before")
    @classmethod
    def trim_text(cls, value):
        return value.strip() if isinstance(value, str) else value


class BirthRecord(BirthCreate):
    id: UUID
    created_at: datetime


def get_connection():
    required = ("DB_NAME", "DB_USER", "DB_PASSWORD")
    missing = [name for name in required if not os.getenv(name)]
    if missing:
        raise RuntimeError(f"Missing required database settings: {', '.join(missing)}")

    try:
        port = int(os.getenv("DB_PORT", "5432"))
    except ValueError as error:
        raise RuntimeError("DB_PORT must be an integer between 1 and 65535") from error
    if not 1 <= port <= 65535:
        raise RuntimeError("DB_PORT must be an integer between 1 and 65535")

    return psycopg2.connect(
        host=os.getenv("DB_HOST", "db-service"),
        port=port,
        dbname=os.environ["DB_NAME"],
        user=os.environ["DB_USER"],
        password=os.environ["DB_PASSWORD"],
    )


def initialize_database():
    with closing(get_connection()) as connection:
        with connection:
            with connection.cursor() as cursor:
                cursor.execute(SCHEMA_SQL)


@asynccontextmanager
async def lifespan(_app: FastAPI):
    initialize_database()
    yield


app = FastAPI(title="Birth Registry API", version="1.0.0", lifespan=lifespan)


@app.exception_handler(RequestValidationError)
async def validation_error_handler(_request, error: RequestValidationError):
    return JSONResponse(
        status_code=400,
        content={"detail": jsonable_encoder(error.errors())},
    )


@app.get("/health")
def health():
    return {"status": "ok"}


@app.post("/births", response_model=BirthRecord, status_code=201)
def create_birth(birth: BirthCreate):
    try:
        with closing(get_connection()) as connection:
            with connection:
                with connection.cursor(cursor_factory=RealDictCursor) as cursor:
                    cursor.execute(
                        """
                        INSERT INTO births
                            (given_name, family_name, date_of_birth, place_of_birth)
                        VALUES (%s, %s, %s, %s)
                        RETURNING id, given_name, family_name, date_of_birth,
                                  place_of_birth, created_at
                        """,
                        (
                            birth.given_name,
                            birth.family_name,
                            birth.date_of_birth,
                            birth.place_of_birth,
                        ),
                    )
                    record = cursor.fetchone()
    except psycopg2.Error as error:
        logger.exception("Failed to register birth")
        raise HTTPException(status_code=503, detail="Database unavailable") from error

    return dict(record)


@app.get("/births/{birth_id}", response_model=BirthRecord)
def get_birth(birth_id: str):
    try:
        record_id = UUID(birth_id)
    except ValueError as error:
        raise HTTPException(status_code=400, detail="Invalid birth ID") from error

    try:
        with closing(get_connection()) as connection:
            with connection:
                with connection.cursor(cursor_factory=RealDictCursor) as cursor:
                    cursor.execute(
                        """
                        SELECT id, given_name, family_name, date_of_birth,
                               place_of_birth, created_at
                        FROM births
                        WHERE id = %s
                        """,
                        (str(record_id),),
                    )
                    record = cursor.fetchone()
    except psycopg2.Error as error:
        logger.exception("Failed to retrieve birth")
        raise HTTPException(status_code=503, detail="Database unavailable") from error

    if record is None:
        raise HTTPException(status_code=404, detail="Birth record not found")
    return dict(record)
