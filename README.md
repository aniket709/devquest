# DevQuest 🚀

**Learn Linux by doing, not memorizing.**

DevQuest is an interactive Linux command-line practice platform where users learn Linux by solving real-world challenges in a terminal environment.

Instead of multiple-choice questions, users write and execute actual Linux commands inside isolated Docker containers. The platform evaluates their work, awards XP and tracks their progress.

The goal is to make learning Linux more practical, engaging and rewarding.

---

## ✨ Features

### 🎯 Interactive Linux Challenges
- Practice Linux using real terminal commands.
- Solve challenges across different difficulty levels.
- Work inside an isolated terminal environment.
- Get evaluated based on the actual filesystem state.

### ⚡ XP and Progression System
- Earn XP by completing challenges.
- Level up as you gain experience.
- Track total XP and progress through the player dashboard.
- View your learning progress.

**Progression:** Every 500 XP advances the player by one level.

### 🐳 Docker-Based Command Execution
- Execute commands inside isolated Docker containers.
- Separate execution from evaluation.
- Resource-limited containers.
- Non-root execution.
- Restricted network access.
- Controlled filesystem environment.

### 🧠 Automated Challenge Evaluation
- Evaluate the actual filesystem state.
- Validate directories, files, contents and permissions.
- Determine whether a challenge has been completed.
- Award XP for successful completion.

### 👤 Authentication and User Management
- Email and password authentication.
- JWT-based authentication.
- Refresh token and session management.
- User progress tracking.

### 🛠️ Admin Dashboard
- User management and account controls.
- Infrastructure health monitoring.
- Docker container monitoring.
- Queue monitoring.
- Worker health and heartbeat monitoring.
- Individual job monitoring with user associations.
- Search, filtering and pagination.

---

## 🏗️ Tech Stack

| Category | Technology |
|---|---|
| Backend | NestJS |
| Language | JavaScript / TypeScript |
| Frontend | Vite |
| Database | PostgreSQL |
| ORM | Prisma |
| Queue Management | BullMQ |
| Cache and Queue Backend | Redis |
| Containerization | Docker |
| Docker Integration | Dockerode |
| API Documentation | Swagger |
| Validation | class-validator |
| Authentication | JWT |

---

## 🧩 Architecture

DevQuest follows a modular backend architecture.

```text
                 Frontend
                    |
                    v
              NestJS API
                    |
        +-----------+-----------+
        |           |           |
        v           v           v
     Auth       Challenges    Progress
        |           |           |
        +-----------+-----------+
                    |
                    v
                PostgreSQL
                    |
                    v
                 Outbox
                    |
                    v
               Redis / BullMQ
                    |
          +---------+---------+
          |                   |
          v                   v
   Execution Worker    Evaluation Worker
          |                   |
          v                   v
     Docker Sandbox      Filesystem Checks
          |                   |
          +---------+---------+
                    |
                    v
              XP and Progress
```

### Command Execution Flow

1. A user starts a challenge.
2. The user enters a Linux command in the terminal.
3. The backend queues the execution request.
4. The execution worker processes the job.
5. Docker executes the command inside an isolated sandbox.
6. Execution results are stored in PostgreSQL.
7. The frontend retrieves the execution status.

### Evaluation Flow

1. The user submits a challenge for evaluation.
2. The evaluation request enters the BullMQ queue.
3. The evaluation worker retrieves the attempt.
4. The evaluator checks the sandbox filesystem.
5. The result is recorded as passed or failed.
6. Successful completion awards XP and updates player progress.

---

## 🔐 Docker Sandbox Security

Command execution is one of the most important parts of DevQuest.

Each sandbox is designed with multiple restrictions:

- Ubuntu 24.04 base image.
- Non-root user execution.
- Network access disabled.
- Read-only root filesystem.
- CPU and memory limits.
- Process count restrictions.
- Restricted writable temporary filesystems.
- No-new-privileges security setting.
- Seccomp restrictions.

Sandbox configuration is designed to reduce the impact of potentially unsafe Linux commands.

---

## 📁 Project Structure

```text
devquest/
│
├── src/
│   ├── admin/
│   │   ├── users/
│   │   └── infrastructure/
│   │
│   ├── auth/
│   ├── users/
│   ├── categories/
│   ├── challenges/
│   ├── attempts/
│   ├── execution/
│   ├── evaluation/
│   ├── progress/
│   ├── leaderboard/
│   ├── prisma/
│   ├── redis/
│   ├── outbox/
│   └── worker/
│
├── frontend/
├── prisma/
├── docker/
├── docker-compose.yml
├── prisma.config.ts
└── package.json
```

---

## ⚙️ Getting Started

### Prerequisites

Make sure you have installed:

- Node.js 20+
- npm
- Docker Desktop or Docker Engine
- Git

### 1. Clone the repository

```bash
git clone <YOUR_REPOSITORY_URL>
cd devquest
```

### 2. Install dependencies

```bash
npm install
```

### 3. Configure environment variables

Create your local environment file using the project's environment template.

Configure the required values for:

- PostgreSQL connection.
- Redis connection.
- JWT authentication.
- Application configuration.

Never commit production secrets or private environment files.

### 4. Start infrastructure services

```bash
docker compose up -d
```

This starts the PostgreSQL and Redis services.

### 5. Generate Prisma Client and run migrations

```bash
npx prisma generate
npx prisma migrate dev
```

### 6. Start the backend

```bash
npm run start:dev
```

### 7. Start the background worker

Open another terminal:

```bash
npm run start:worker
```

The worker process handles asynchronous command execution and challenge evaluation.

### 8. Start the frontend

Open another terminal:

```bash
cd frontend
npm install
npm run dev
```

### 9. Open API documentation

Once the backend is running:

http://localhost:3000/api/docs

---

## 📊 Infrastructure Monitoring

DevQuest includes an admin infrastructure monitoring system.

| Endpoint | Description |
|---|---|
| `/admin/infrastructure/health` | API, database and Redis health |
| `/admin/infrastructure/docker` | Docker sandbox monitoring |
| `/admin/infrastructure/queues` | BullMQ queue monitoring |
| `/admin/infrastructure/workers` | Worker health and activity |
| `/admin/infrastructure/jobs` | Individual job monitoring |

All infrastructure endpoints require admin authorization.

---

## 🗺️ Future Improvements

- More Linux challenge categories.
- Networking and database challenges.
- Improved player experience.
- Historical infrastructure analytics.
- Alert and incident monitoring.
- Centralized application logs.
- Production deployment and scaling.
- Expanded automated testing.

---

## 🎯 Project Goal

DevQuest aims to make technical learning practical.

The idea is simple:

**Don't just learn commands. Execute them, solve problems and prove your skills.**

---

## 👨‍💻 Author

Developed as an independent full-stack/backend engineering project.

Built with a focus on backend architecture, asynchronous processing, Docker-based execution, database design and infrastructure reliability.

**DevQuest — Learn by executing.**
