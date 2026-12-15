# DevQuest — Project Context & Development Handoff

## 1. Project Overview

Project name: DevQuest

DevQuest is a developer-focused interactive learning platform.

The goal is to help developers learn technical skills through practical challenges rather than multiple-choice quizzes.

The first learning track is Linux.

Example challenge:

"You are inside `/home/developer`. Find all `.log` files inside the logs directory and its subdirectories."

Users should enter actual Linux commands, execute them in a terminal environment, and receive scores based on the outcome.

Future learning tracks:
- Linux and Shell
- Database and SQL
- Networking
- Git and GitHub
- Docker and Kubernetes

## 2. Technology Stack

Backend:
- NestJS 11
- TypeScript
- Prisma ORM 7
- PostgreSQL
- Redis
- BullMQ
- Docker

API documentation:
- Swagger using @nestjs/swagger

Frontend will be developed separately.

## 3. Architecture Decisions

These decisions are already finalized:

1. Actual Linux command execution inside Docker containers, not a simulated terminal.
2. Outcome-based challenge validation, not exact command matching.
3. Execution worker must be separate from the NestJS API.
4. Never execute user-submitted commands directly inside the API server.
5. Use isolated, restricted Docker environments for execution.
6. Use Redis and BullMQ for asynchronous execution jobs.
7. PostgreSQL is the primary persistent database.

## 4. Current Development Progress

The project has been initialized using NestJS.

Docker Compose, environment configuration, PostgreSQL and Redis setup have been confirmed.

Prisma 7 setup and schema development have been worked on.

The category portion is the current completed milestone, according to the user.

Existing/planned NestJS module structure:

- prisma
- redis
- auth
- users
- categories
- challenges
- attempts
- progress
- leaderboard

Additional planned modules:

- execution
- game-engine
- achievements
- modules
- levels

Do not recreate completed functionality without first checking the existing source files.

## 5. Database Schema

The current Prisma schema contains these models:

### User
Stores user accounts, authentication information and total XP.

### Session
Stores hashed refresh tokens, expiration, revocation and session metadata.

### ChallengeCategory
Stores challenge categories with name, slug, description, sort order and publishing status.

### Challenge
Stores individual challenges, including:
- Title
- Slug
- Description
- Instructions
- Difficulty
- Category relationship
- XP reward
- Sort order
- Execution timeout
- Publishing status

### ChallengeHint
Stores hints belonging to individual challenges.

### ChallengeProgress
Stores user-specific challenge progress:
- Status
- Best score
- Attempts count
- Earned XP
- Start time
- Last attempt
- Completion time

Unique constraint: userId + challengeId.

### ChallengeAttempt
Stores individual challenge submissions:
- User
- Challenge
- Score
- Completion status
- Start time
- Completion time

### XPTransaction
Stores XP history:
- User
- Optional challenge
- Amount
- Reason
- Idempotency key

The idempotency key is unique to prevent duplicate transactions.

### Enums

Difficulty:
- BEGINNER
- INTERMEDIATE
- ADVANCED

ChallengeProgressStatus:
- IN_PROGRESS
- COMPLETED

XPTransactionReason:
- CHALLENGE_COMPLETED
- HINT_USED
- BONUS
- ADMIN_ADJUSTMENT

The complete Prisma schema is available in the original conversation and should be treated as the source of truth. Do not redesign it unnecessarily.

## 6. Development Roadmap

### Phase 1 — Foundation
- NestJS setup
- PostgreSQL
- Prisma
- Docker Compose
- Redis
- Authentication
- User management
- Categories

### Phase 2 — Game Engine
- Challenge CRUD
- Challenge hints
- Challenge submission
- Attempt tracking
- Progress tracking
- XP calculation

### Phase 3 — Linux Execution Engine
- Docker-based Linux environment
- Execution worker
- Filesystem initialization
- Command execution
- Outcome-based validation
- Timeout and resource limits

### Phase 4 — Gamification
- User progression
- Leaderboard
- Achievements
- Streaks

### Phase 5 — Frontend
- Dashboard
- Category and challenge selection
- Interactive terminal
- XP display
- Leaderboard
- Challenge history

## 7. Immediate Next Task

Start implementing the Challenge Module.

Expected APIs:

Admin:
- POST /challenges
- PATCH /challenges/:id
- DELETE /challenges/:id

Public:
- GET /challenges
- GET /challenges/:slug
- GET /challenges/category/:categorySlug

Also implement challenge hint management.

Requirements:
- Use DTO validation.
- Use PrismaService.
- Validate category existence.
- Support pagination.
- Support difficulty filtering.
- Support published/unpublished challenges.
- Only admins can create, update or delete challenges.
- Public users should only see published challenges.

After that, implement attempts, progress and XP transactions.

## 8. Coding Preferences

Follow these development practices:

1. Work one step at a time.
2. Explain the purpose of each important file.
3. Give complete code with correct file paths.
4. Do not skip imports or dependencies.
5. Do not assume a file exists; inspect the existing structure first.
6. Explain database relationships when they matter.
7. Provide exact terminal commands.
8. Provide exact Postman URLs, HTTP methods, headers and JSON bodies.
9. Test each feature before proceeding.
10. Avoid unnecessary abstractions and overengineering.

The user is primarily a Node.js backend developer and is comfortable with NestJS, TypeScript, Express, PostgreSQL and Prisma.

## 9. Instructions for Continuing

Continue from the existing project, not from scratch.

First verify the current source structure and completed category implementation.

Then start the Challenge Module.

Do not jump directly to Docker execution. Complete the challenge, attempt, progress and XP backend functionality first.

The long-term objective is to build DevQuest as a real, scalable developer learning platform, not just a basic CRUD application.



One question: Do you want the terminal to behave like a real Linux terminal, where users can execute multiple commands in the same attempt and retain their filesystem and current directory?