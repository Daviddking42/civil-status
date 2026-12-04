# Birth Registry

Birth Registry is a React interface backed by a FastAPI microservice and
PostgreSQL 16. The API registers records, retrieves them by UUID, and exposes a
health endpoint. FastAPI's `/docs` provides interactive API documentation.

## Local development with Docker Compose

Copy `.env.example` to `.env` and set a local database password, then start the
database, API, and frontend:

```sh
cp .env.example .env
docker compose up --build
```

Open the React interface at <http://localhost:30080>, the API documentation at
<http://localhost:8000/docs>, or the health endpoint at <http://localhost:8000/health>.
The database uses a named Docker volume so records survive container restarts.

## Backend and frontend tests/builds

```sh
python -m venv .venv
. .venv/bin/activate
pip install -r app/requirements-dev.txt
pytest

cd frontend
npm ci
npm run build
```

GitHub Actions runs the backend tests, frontend build, and container builds on
pull requests and pushes to `main`. Docker Hub publishing and deployment require
Joy's registry credentials and a cluster accessible to the deployment runner;
those credentials are intentionally not stored in this repository.

## Images

Build the API, database, and UI images from the repository root:

```sh
docker build -f app/Dockerfile -t birth-registry-api:local .
docker build -f db/Dockerfile -t birth-registry-db:local .
docker build -t birth-registry-web:local ./frontend
```

The database image is based on `postgres:16-alpine` and installs the initial
schema from `db/init.sql`.

## Kubernetes demo

Review the password in `k8s/app/db-secret.template`, copy it to
`k8s/app/db-secret.yaml`, and replace the example password before applying the
manifests. The generated `db-secret.yaml` is git-ignored.

```sh
cp k8s/app/db-secret.template k8s/app/db-secret.yaml
# Edit POSTGRES_PASSWORD in db-secret.yaml
kubectl apply -f k8s/app/
```

The frontend is exposed through NodePort `30080`; the API and database use
internal ClusterIP services. Set the API and frontend image names to images
available to your Minikube or kind cluster before applying. Build and load the
database image as well. See
[docs/contract.md](docs/contract.md) for the API schema and response behavior.
