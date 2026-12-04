from datetime import date, datetime, timezone
from uuid import UUID, uuid4

import pytest
from fastapi.testclient import TestClient

from app import main


class FakeCursor:
    def __init__(self, records, queries):
        self.records = records
        self.queries = queries
        self.result = None

    def __enter__(self):
        return self

    def __exit__(self, *_args):
        return False

    def execute(self, query, values=None):
        self.queries.append((query, values))
        if query.lstrip().startswith("INSERT"):
            record = {
                "id": uuid4(),
                "given_name": values[0],
                "family_name": values[1],
                "date_of_birth": values[2],
                "place_of_birth": values[3],
                "created_at": datetime.now(timezone.utc),
            }
            self.records[str(record["id"])] = record
            self.result = record
        elif query.lstrip().startswith("SELECT"):
            self.result = self.records.get(str(values[0]))

    def fetchone(self):
        return self.result


class FakeConnection:
    def __init__(self, records, queries):
        self.records = records
        self.queries = queries

    def __enter__(self):
        return self

    def __exit__(self, *_args):
        return False

    def cursor(self, cursor_factory=None):
        return FakeCursor(self.records, self.queries)

    def close(self):
        pass


@pytest.fixture
def api_client(monkeypatch):
    records = {}
    queries = []
    monkeypatch.setattr(
        main,
        "get_connection",
        lambda: FakeConnection(records, queries),
    )
    with TestClient(main.app) as client:
        yield client, records, queries


def test_health_endpoint(api_client):
    client, _, _ = api_client

    response = client.get("/health")

    assert response.status_code == 200
    assert response.json() == {"status": "ok"}


def test_registers_and_retrieves_a_birth(api_client):
    client, records, queries = api_client
    birth = {
        "given_name": " Ada ",
        "family_name": "Lovelace",
        "date_of_birth": "1815-12-10",
        "place_of_birth": "London",
    }

    created_response = client.post("/births", json=birth)

    assert created_response.status_code == 201
    created = created_response.json()
    assert created["given_name"] == "Ada"
    assert created["date_of_birth"] == "1815-12-10"
    assert UUID(created["id"])
    assert len(records) == 1
    assert "%s" in queries[1][0]
    assert queries[1][1] == ("Ada", "Lovelace", date(1815, 12, 10), "London")

    retrieved_response = client.get(f"/births/{created['id']}")

    assert retrieved_response.status_code == 200
    assert retrieved_response.json() == created


@pytest.mark.parametrize(
    "birth",
    [
        {"given_name": "Ada", "family_name": "Lovelace", "date_of_birth": "1815-02-30", "place_of_birth": "London"},
        {"given_name": " ", "family_name": "Lovelace", "date_of_birth": "1815-12-10", "place_of_birth": "London"},
        {"given_name": "Ada", "family_name": "Lovelace", "date_of_birth": "1815-12-10", "place_of_birth": "x" * 201},
    ],
)
def test_rejects_invalid_birth_data(api_client, birth):
    client, _, _ = api_client

    response = client.post("/births", json=birth)

    assert response.status_code == 400


def test_returns_bad_request_for_invalid_id_and_not_found_for_unknown_id(api_client):
    client, _, _ = api_client

    assert client.get("/births/not-a-uuid").status_code == 400
    assert client.get(f"/births/{uuid4()}").status_code == 404


def test_returns_service_unavailable_when_database_is_down(monkeypatch):
    def fail_connection():
        import psycopg2

        raise psycopg2.OperationalError("database down")

    monkeypatch.setattr(main, "initialize_database", lambda: None)
    monkeypatch.setattr(main, "get_connection", fail_connection)
    with TestClient(main.app) as client:
        response = client.post(
            "/births",
            json={
                "given_name": "Ada",
                "family_name": "Lovelace",
                "date_of_birth": "1815-12-10",
                "place_of_birth": "London",
            },
        )

    assert response.status_code == 503
    assert response.json()["detail"] == "Database unavailable"
