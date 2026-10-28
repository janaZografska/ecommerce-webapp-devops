# Ecommerce Web Application — DevOps Implementation

> A practical, end-to-end DevOps project demonstrating containerization, Kubernetes orchestration, automated testing, container image publication, and automated deployment to a local Minikube cluster.

**Environment:** Windows 11 · Docker Desktop · Minikube · GitHub Actions · GitHub Container Registry (GHCR)  
**Application:** React frontend · Nginx · two Java 11 / Spring Boot microservices · MySQL 8.0  
**Validation:** Automated application tests and builds completed locally; updated images deployed through CI/CD; application flows manually checked in the deployed browser

## 1. Project overview

The starting point was an existing ecommerce application containing a React frontend and two Spring Boot backend services. The objective was to build and operate the **delivery infrastructure** around that application: containerize each component, deploy it to Kubernetes, introduce health monitoring and rollout controls, and automate the path from a Git change to a running application.

The project began with a standalone Docker environment and evolved into a **single-node Minikube deployment**, followed by GitHub Actions CI/CD and a Windows self-hosted deployment runner. Application functionality was subsequently improved and validated, including product retrieval, authentication, a lightweight shopping cart, and automated endpoint/frontend tests.

This is a **local interview/demo environment**, not an internet-facing production deployment.

**Repository:** [ecommerce-webapp-devops](https://github.com/janaZografska/ecommerce-webapp-devops)  
**Original application:** [01abhishek10/ecommerce-webapp](https://github.com/01abhishek10/ecommerce-webapp)

## 2. Application components

| Component | Technology | Container port | Responsibility |
| --- | --- | ---: | --- |
| Frontend | React, built with Node.js and served by Nginx | 80 | User interface and reverse proxy for API calls |
| Product-service | Java 11, Spring Boot, Maven | 8082 | Product listing and retrieval |
| Produser | Java 11, Spring Boot, Maven, Spring Security/JWT | 9000 | Registration, login, users, profiles, and demo wallet |
| MySQL | MySQL 8.0 | 3306 | Persistent application data for both backends |

The frontend uses **one browser-facing origin**. Nginx routes `/api/products` requests to Product-service and the other configured `/api/` requests to Produser. The backend services do not call one another directly.

The shopping cart's selected items and quantities are managed in the React application and stored per user in browser `localStorage`. The existing backend `Cart` entity is retained because it is used for the **demo wallet**, not shopping-cart line items.

## 3. Architecture evolution

### Phase A — Standalone Docker

Each component was built as an independent Docker image and run as a container on a shared Docker bridge network, `ecommerce-network`.

```mermaid
flowchart LR
    Browser[Browser] -->|localhost:8088| Nginx["React + Nginx container<br/>port 80"]
    subgraph Network["Docker network: ecommerce-network"]
        Nginx -->|/api/products* :8082| Product["Product-service<br/>:8082"]
        Nginx -->|other /api/* :9000| User["Produser<br/>:9000"]
        Product -->|JDBC :3306| DB[("MySQL 8.0<br/>stock_db")]
        User -->|JDBC :3306| DB
    end
```

The standalone containers used host ports **8088** (frontend), **8082** (Product-service), **9000** (Produser), and **3306** (MySQL) during local development, with host bindings set up for local access. This environment was used to validate Dockerfiles, networking, APIs, and database connectivity before Kubernetes was introduced.

### Phase B — Kubernetes on Minikube

Minikube runs with the **Docker driver** on Windows. Kubernetes runs inside the Minikube environment; its application Pods are separate from the standalone Docker containers.

```mermaid
flowchart TB
    Browser[Local browser] -->|minikube service frontend --url| NP["frontend Service<br/>NodePort 30080"]

    subgraph Cluster[Single-node Minikube Kubernetes cluster]
        CP["Control plane<br/>API server / etcd / scheduler / controller manager"]
        subgraph Node["Worker node — also hosts the control plane"]
            Kubelet["kubelet + containerd + kube-proxy"]
            NP --> FE["frontend Pod<br/>React / Nginx :80"]
            FE -->|Product API| PSVC["product-service Service<br/>ClusterIP :8082"]
            FE -->|Auth / user API| USVC["produser Service<br/>ClusterIP :9000"]
            PSVC --> P["product-service Pod<br/>Spring Boot :8082"]
            USVC --> U["produser Pod<br/>Spring Boot :9000"]
            P -->|JDBC| DBSVC["mysql Service<br/>ClusterIP :3306"]
            U -->|JDBC| DBSVC
            DBSVC --> DB["mysql Pod<br/>MySQL 8.0 :3306"]
            DB --> PVC[("PersistentVolumeClaim<br/>MySQL data")]
        end
        CP -. schedules / reconciles .-> Kubelet
        CFG["ConfigMaps / Secrets"] -. configuration .-> P
        CFG -. configuration .-> U
    end
```

**Kubernetes objects and decisions**

- **Deployments:** `frontend`, `product-service`, `produser`, and `mysql`.
- **Services:** Stable internal discovery for the application components; `frontend` is exposed through a NodePort Service (port **30080**).
- **Configuration:** ConfigMaps and environment variables for non-sensitive settings; Kubernetes Secret references for database passwords and the JWT secret.
- **Storage:** A PersistentVolumeClaim preserves MySQL data when its Pod is replaced.
- **Health:** Startup, readiness, and liveness probes; CPU/memory resource requests and limits.
- **Observability:** Kubernetes logs and resource inspection; Metrics Server is installed for resource usage metrics.
- **Deployment strategy:** `Recreate` for the two Java backends and MySQL; `RollingUpdate` for the frontend. `Recreate` reduces peak memory usage on the resource-constrained single-node laptop, at the expense of possible downtime during an update.

The Kubernetes API server, scheduler, controllers, kubelet, and runtime provide orchestration: desired-state reconciliation, Pod placement, container lifecycle, health checks, and service discovery. The application is **not publicly hosted**; it is reached from the local machine through Minikube networking.

## 4. Database architecture and trade-offs

Both backend services connect to the **same MySQL instance, logical database (`stock_db`), and application database account**.

| Service | JPA-mapped tables |
| --- | --- |
| Product-service | `product` |
| Produser | `users`, `roles`, `cart` |

The tables are logically separated by service ownership, but **database permissions do not independently enforce that boundary**. Both services currently use `spring.jpa.hibernate.ddl-auto=update`, which permits Hibernate to adjust mapped database structures at startup. Produser also initializes the two application roles through `INSERT IGNORE` statements in `data.sql`, with SQL initialization enabled.

This configuration was deliberately retained for the small local assignment, rather than risking a last-minute migration of a working database. For a production design, improvements would include separate logical databases or schemas, least-privilege application users, explicit versioned schema migrations, backup/restore procedures, and stronger data-ownership boundaries.

**Do not delete the MySQL PVC or reset the database when updating the application.**

## 5. Source control and CI/CD

### Git workflow

The intended promotion workflow is:

```text
feature/*  →  pull request to develop  →  pull request to main
```

Pull requests are validated before merge. Because repository-level branch protection is limited, required check results are reviewed manually before merging.

### CI — GitHub Actions

Workflow: `.github/workflows/ci.yml`

CI runs for pull requests targeting `develop`/`main` and for pushes to those branches. It uses **GitHub-hosted Ubuntu runners** to:

1. Check out the repository.
2. Execute the two Spring Boot services' Maven tests, with temporary MySQL services where required by tests.
3. Build Docker images for Product-service, Produser, and the frontend on validation runs.
4. On successful `main` release runs, publish the three images to **GHCR**, tagged with the release commit SHA.

Images published on a release follow this naming scheme:

```text
ghcr.io/janazografska/ecommerce-product-service:<release-sha>
ghcr.io/janazografska/ecommerce-produser:<release-sha>
ghcr.io/janazografska/ecommerce-frontend:<release-sha>
```

Using a Git commit SHA, rather than relying on `latest`, makes it possible to identify which source revision an image represents.

### CD — GitHub Actions + self-hosted runner

Workflow: `.github/workflows/cd.yml`

The CD workflow is configured to run after a **successful release CI workflow on `main`** (`workflow_run`), and also supports manual `workflow_dispatch` when needed.

The runner is a **Windows self-hosted GitHub Actions runner**, labeled `minikube-deploy`, on the same computer that hosts Docker Desktop and Minikube. A GitHub-hosted runner cannot directly access this private local Kubernetes environment; the self-hosted runner provides that connectivity.

The deployment process:

1. Uses the successful release commit SHA to select the expected release images and deployment code.
2. Authenticates to GHCR and downloads the three application images.
3. Loads the images into Minikube's **containerd** image store.
4. Applies/updates the Kubernetes application Deployments.
5. Waits for rollouts and performs verification/smoke checks.

Product-service has an additional deployment script, `scripts/deploy-product-service.ps1`, which performs Kustomize rendering, release-annotation validation, Kubernetes server-side validation, rollout verification, and an HTTP smoke test. Produser and frontend image updates currently use `kubectl set image` plus rollout verification.

**Known deployment trade-off:** the Product-service update is Kustomize-driven, while the other two application updates are imperative. As a result, their live image references can differ from images declared in the base manifests. A future improvement would make all application deployments fully declarative and reconcile them from a single versioned source of truth.

### Full delivery flow

```mermaid
flowchart LR
    DEV["Developer<br/>feature branch"] --> PR1[PR to develop]
    PR1 --> CHECK1["CI: tests + Docker builds"]
    CHECK1 --> MERGE1[Merge develop]
    MERGE1 --> PR2[PR to main]
    PR2 --> CHECK2["CI validation"]
    CHECK2 --> MAIN[Merge main]
    MAIN --> RELEASE["Release CI: tests + image builds"]
    RELEASE --> GHCR["GHCR<br/>3 images tagged by SHA"]
    RELEASE -->|successful workflow_run| CD["CD: Windows runner"]
    GHCR --> CD
    CD --> MK["Minikube<br/>containerd image store"]
    MK --> K8S["Update Deployments<br/>verify rollouts + smoke test"]
    K8S --> APP[Running application]
```

**Security boundary:** untrusted pull-request code must not be run on the privileged self-hosted runner. The deployment runner is intended for the trusted release deployment workflow.

## 6. Application functionality and API routes

The current application supports public product browsing, signup/login with JWT, user profiles, a demo wallet, and a simple cart (quantity changes, removal, totals, per-user browser storage). It does **not** implement checkout or payments.

| Service | Method | Path | Purpose |
| --- | --- | --- | --- |
| Product-service | GET | `/api/products` | All products (including an empty JSON list) |
| Product-service | GET | `/api/products/{id}` | Single product / 404 if absent |
| Product-service | POST | `/api/{id}` | Retained legacy product lookup; not a product-creation operation |
| Product-service | GET | `/test/` | Diagnostic endpoint |
| Produser | POST | `/api/auth/signup` | Register user |
| Produser | POST | `/api/auth/signin` | Authenticate and obtain JWT |
| Produser | GET | `/api/user/me` | Current authenticated user |
| Produser | GET | `/api/users/{username}` | User profile and wallet balance |
| Produser | POST | `/api/users/{username}/addMoney` | Update own demo wallet; authenticated owner only |
| Produser | GET | `/api/user/checkUsernameAvailability` | Username availability |
| Produser | GET | `/api/user/checkEmailAvailability` | Email availability |

The frontend's Nginx configuration proxies the intended API paths. The legacy Product-service `POST /api/{id}` and `/test/` are not exposed through the current frontend product-proxy prefix; they are primarily direct-service endpoints.

The product-list and product-detail responses include an `X-App-Version: v2` header, used to demonstrate that a source-code change propagated through the automated release process.

**Expected browser behavior:** visiting `/` loads the React application; visiting `/api/products` directly displays a JSON response such as `[]` when no products exist. The frontend previously had a service worker that could incorrectly serve cached React HTML for direct API navigation. Service-worker registration was disabled and targeted unregistration added in the updated application.

## 7. Testing and verification

The local validation and subsequent deployment checks included:

| Test group | Result |
| --- | --- |
| Product-service controller tests | 5 passed |
| Produser endpoint/security tests | 10 passed |
| React unit and routed integration tests | 18 passed across 5 suites |
| React production build | Passed |
| Local Docker image builds | Product-service, Produser, Frontend successful |
| Manual local testing | Product API and application functionality checked using the updated standalone Docker containers |
| Manual deployed-browser testing | Application pages and features checked after the Kubernetes release; this is not an automated E2E test suite |

The targeted local tests use mocks where applicable. They do **not** replace database-backed integration testing or an automated browser E2E suite. The release pipeline ran its configured CI checks, and the deployed application was also exercised manually through the browser.

From the repository root, targeted tests can be run in PowerShell:

```powershell
cd backend/product-service
.\mvnw.cmd -q -Dtest=ProductControllerTest test

cd ../produser
.\mvnw.cmd -q -Dtest=EndpointsTest test

cd ../../frontend
$env:CI = 'true'
npm.cmd test -- --watch=false --runInBand
npm.cmd run build
Remove-Item Env:\CI
```

## 8. Running and inspecting the deployment

### Local prerequisites

- Docker Desktop running
- Minikube running with the Docker driver
- `minikube` and Kubernetes CLI available in PowerShell
- Appropriate local Kubernetes configuration and Secrets already provisioned
- Windows self-hosted runner online for automated CD

**This repository's deployed Minikube environment depends on local configuration, registry access, credentials, and a running self-hosted runner.** Those are not bundled into this README, and private values should never be committed.

Start the existing self-hosted runner in a separate PowerShell window when deployment automation is needed:

```powershell
cd <your-actions-runner-directory>
.\run.cmd
```

Open the Kubernetes frontend from Windows:

```powershell
minikube service frontend --url
```

On Windows with the Docker driver, this may open a temporary tunnel. Keep its terminal session open while using the returned URL. The standalone Docker frontend, when running, is instead accessed at `http://localhost:8088` and is **not** the Kubernetes deployment.

### Standalone Docker environment (local validation)

Before Kubernetes, the application was also run using four standalone containers on the `ecommerce-network` bridge network. Its browser-facing URL is `http://localhost:8088/` and the API is available at `http://localhost:8088/api/products`. This is a **different environment** from the Minikube deployment.

For an existing local setup, the MySQL and application containers can be managed through Docker Desktop. If application source has changed, **rebuild the Docker images and recreate the application containers**: restarting an existing container does not replace the image from which it was created. Retain the existing database container and data.

To build from the source folders in Windows PowerShell, after Maven package steps for the backends:

```powershell
cd backend/product-service
.\mvnw.cmd -q -DskipTests package
docker build -t ecommerce-product-service:validation .

cd ../produser
.\mvnw.cmd -q -DskipTests package
docker build -t ecommerce-produser:validation .

cd ../../frontend
docker build -t ecommerce-frontend:validation .
```

Container creation requires the correct network, port mappings, database connection settings, and secrets; these are environment-specific and not embedded as credentials in this README.

### Useful operations

```powershell
# Application workload status and deployed images
minikube kubectl -- get deployments -o wide
minikube kubectl -- get pods -o wide
minikube kubectl -- get services

# Health and troubleshooting
minikube kubectl -- describe deployment product-service
minikube kubectl -- logs deployment/product-service --tail=100
minikube kubectl -- logs deployment/produser --tail=100
minikube kubectl -- logs deployment/frontend --tail=100

# Resource usage (Metrics Server)
minikube kubectl -- top pods

# Rollout status and revision history
minikube kubectl -- rollout status deployment/product-service
minikube kubectl -- rollout history deployment/product-service
```

Rollback has been practiced as part of the assignment. A rollback should use a **known-good application revision**, be followed by health/API checks, and avoid any action that removes or reinitializes the MySQL PVC. `Recreate` backends can experience temporary unavailability during changes.

## 9. Design decisions and known limitations

| Decision or limitation | Rationale / future improvement |
| --- | --- |
| Single-node local Minikube | Good for learning and demonstrating orchestration; not highly available |
| `Recreate` for Java backends | Prevents overlapping memory-heavy Pods on a constrained laptop; allows brief downtime |
| Shared MySQL database and account | Simpler demo setup; production would isolate ownership and permissions |
| Hibernate `ddl-auto=update` | Convenient for the original app; production should use explicit migrations |
| Windows self-hosted CD runner | Can reach local Minikube; requires the host and runner to remain online |
| Imperative image updates for two services | Functional for this assignment; should move to declarative, drift-resistant GitOps-style deployment management |
| Frontend-managed cart | Simple cart with per-user browser storage; no cross-device synchronization, live price revalidation, or checkout |
| Public user-profile endpoint | Existing behavior exposes wallet balance; production should enforce appropriate privacy/authorization rules |
| Demo wallet | No real payment integration or concurrency-safe financial ledger |
| Residual legacy routes and labels | The cart UI replaces an old polling flow, but some legacy structure remains |
| No external cloud hosting | Cluster and applications are accessible locally, not as a publicly available production service |

## 10. Outcomes

This project demonstrates a working progression from **manual container deployment** to a **Kubernetes application** and finally an **automated, commit-versioned CI/CD release workflow**. It includes image builds, test gates, GHCR publication, deployment via a local Windows runner, health checks, rollout verification, persistence, and rollback practice.

The goal is not to claim production readiness. It is to show the ability to construct the delivery path, diagnose integration problems, make practical resource/safety trade-offs, and explain how the architecture could be hardened for a real production environment.
