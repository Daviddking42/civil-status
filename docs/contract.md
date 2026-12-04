# Birth Registry API contract

The FastAPI service listens on port `8000`. Interactive OpenAPI documentation
is available at `/docs`.

## `POST /births`

Registers a birth. Send a JSON object with all of these fields:

| Field | Type | Constraints |
| --- | --- | --- |
| `given_name` | string | Required, 1–200 characters after trimming |
| `family_name` | string | Required, 1–200 characters after trimming |
| `date_of_birth` | string | Required, valid date in `YYYY-MM-DD` format |
| `place_of_birth` | string | Required, 1–200 characters after trimming |

Example request:

```json
{
  "given_name": "Ada",
  "family_name": "Lovelace",
  "date_of_birth": "1815-12-10",
  "place_of_birth": "London"
}
```

Returns `201 Created` with the created record:

```json
{
  "id": "71a9e3ce-c61f-4e31-bacb-e58c9b9bbeca",
  "given_name": "Ada",
  "family_name": "Lovelace",
  "date_of_birth": "1815-12-10",
  "place_of_birth": "London",
  "created_at": "2026-12-04T13:55:38.692Z"
}
```

Invalid JSON or field values return `400 Bad Request`. Database errors return
`503 Service Unavailable`.

## `GET /births/{id}`

Returns the matching record with `200 OK`. IDs are UUIDs. A malformed ID returns
`400 Bad Request`; an unknown UUID returns `404 Not Found`.

## `GET /health`

Returns `200 OK` with `{"status":"ok"}` while the HTTP process is running. It is
used by the Kubernetes readiness and liveness probes.

## Database configuration

The service uses PostgreSQL. `DB_NAME`, `DB_USER`, and `DB_PASSWORD` are required.
`DB_HOST` defaults to `db-service`, and `DB_PORT` defaults to `5432`. At startup,
the service creates the `births` table if it does not exist.
