# Birth Registry Service

A Node.js REST API for registering and retrieving birth records using PostgreSQL.

## Run locally

Install dependencies and provide the database settings:

```sh
npm ci
DB_NAME=birth_registry DB_USER=birth_registry DB_PASSWORD=change-me npm start
```

`DB_HOST` defaults to `db-service`; `DB_PORT` defaults to `5432`. The service
creates its `births` table on startup and listens on port `3000` by default.

Run unit tests with `npm test`.

## Docker and Kubernetes

Build the image from the repository root with
`docker build -f app/Dockerfile -t birth-registry:latest .`. Apply
`k8s/app/deployment.yaml` and `k8s/app/service.yaml` after making the image
available to the cluster and creating the database password secret:

```sh
kubectl create secret generic birth-registry-db --from-literal=password='your-db-password'
kubectl apply -f k8s/app/
```

The NodePort service is exposed on port `30080`.

See [docs/contract.md](docs/contract.md) for request and response details.
