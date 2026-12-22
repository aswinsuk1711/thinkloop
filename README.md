# ThinkLoop

ThinkLoop is a coaching and learning workspace built with Vite, React, TypeScript, Tailwind CSS v4, and Supabase. Coaches create challenges and assign them to registered learners; learners submit evolving responses and receive deterministic reflection prompts.

## Requirements

- Node.js 20.19+ or 22.12+
- A Supabase project

## Run locally

```sh
npm install
cp .env.example .env
```

Set `VITE_SUPABASE_URL` and `VITE_SUPABASE_ANON_KEY` in `.env` using the browser-safe project URL and publishable/anon key from Supabase. Do not put a service-role key in the client environment.

In the Supabase SQL Editor, run [`supabase/schema.sql`](supabase/schema.sql) to create the tables, signup profile trigger, Row Level Security policies, assignment RPC, and atomic submission-versioning RPC. Then start the app:

```sh
npm run dev
```

The app shows a setup guide when Supabase credentials are not configured. With email confirmation enabled, learners and coaches must confirm their email before signing in.

## Product flow

1. Sign up as a coach or learner.
2. A coach creates a challenge with a description, objective, rubric, and registered learner email.
3. The learner writes a response and saves it. ThinkLoop stores each attempt as a new version, updates assignment status, and generates up to four deterministic reflection questions.
4. The learner can revise and submit again. Coaches can view assigned challenge progress and submitted reasoning.

Reflection prompts are rule-based in v1.0 and are not AI feedback. The app does not expose server credentials or call an AI service.

## Commands

```sh
npm run dev       # local development
npm run build     # TypeScript checks and production build
npm run preview   # preview the production build
```
