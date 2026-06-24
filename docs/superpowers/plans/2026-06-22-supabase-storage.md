# Supabase Storage Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Replace the temporary `.data/polls.json` backend with Supabase PostgreSQL storage while keeping the current Next API contract stable.

**Architecture:** Keep client components calling `/api/polls` and `/api/polls/[pollId]`. Move persistence behind `src/lib/pollRepository.ts`, with schema mapping isolated in a Supabase repository module so Kakao Auth can be added next without rewriting the voting UI.

**Tech Stack:** Next.js App Router, TypeScript, Supabase PostgreSQL, `@supabase/supabase-js`.

---

### Task 1: Database Schema

**Files:**
- Create: `supabase/migrations/20260622110000_initial_poll_schema.sql`
- Modify: Supabase project `bdiwvmbtkzhdmixqaltt`

- [ ] Create enum types for poll status, vote status, participant source, and participant claim status.
- [ ] Create normalized tables: `event_polls`, `event_options`, `participant_slots`, `votes`, `confirmed_event_details`.
- [ ] Add constraints for one vote per option/slot and one claimed slot per user per poll.
- [ ] Apply the migration to Supabase.

### Task 2: Supabase Runtime Config

**Files:**
- Modify: `.env.example`
- Create: `.env.local`
- Modify: `package.json`

- [ ] Add Supabase URL and publishable key variables.
- [ ] Add `@supabase/supabase-js`.
- [ ] Keep service-role access out of browser-facing code.

### Task 3: Repository Adapter

**Files:**
- Create: `src/lib/supabaseServer.ts`
- Create: `src/lib/supabasePollRepository.ts`
- Modify: `src/lib/pollRepository.ts`

- [ ] Map database rows to existing `EventPoll` domain shape.
- [ ] Keep current mutation functions: create, claim, release, vote, confirm, clear.
- [ ] Reuse existing pure poll logic before saving snapshots to normalized tables.

### Task 4: Verification

**Files:**
- Existing app files only.

- [ ] Run `npm run build`.
- [ ] Verify API routes compile.
- [ ] If possible, smoke test create/read/update flows through the app.

