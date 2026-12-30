# GEUC HR System — Living PRD & Architecture Blueprint

> **Purpose:** This document is the single source of truth for the GEUC Church HR System. It tracks what has been decided, what is still open, the system architecture, database design, and current build status so any new development session can pick up seamlessly with full context.
>
> **Last Updated:** 2026-12-15

---

## 1. Project Overview & Scope

- **Organization:** Local church (GEUC), currently ~15 paid staff (12 full-time, ~3 contract workers), expected to grow.
- **Goal:** Proactively digitalize HR operations from the ground up with a clean, scalable system.
- **Target Users (In Scope):** Paid staff only — **Full-time**, **Part-time**, and **Contract workers**.
- **Out of Scope:** Unpaid volunteers and ministry teams (e.g., Digital, Worship, Outreach teams).

---

## 2. Tech Stack & Repository Structure

- **Architecture:** Standalone web application (not coupled to `my.geuc.et` internal APIs for org chart).
- **Repository:** Single monorepo (local Git initialized; GitHub remote to be connected later).
  - `/apps/web` — **Next.js** (App Router, TypeScript)
  - `/apps/api` — **Express** (TypeScript, modular feature-based architecture)
- **Database & ORM:** **PostgreSQL** with **Prisma ORM**.

---

## 3. Decided Architecture & Core Rules

### 3.1 Authentication (`GEUCAuth` + Email/Password)
- **Dual Sign-In:**
  1. **GEUCAuth (`https://auth.geuc.et`) — OAuth2 + PKCE:** Primary sign-in for church members/staff.
     - Flow: `GET /api/oauth/authorize` (with `code_challenge` S256 & `state`) → `POST /api/oauth/token` → `GET /api/oauth/userinfo`.
     - Tokens: Signed **RS256 JWTs** (15-min access token), verified locally via JWKS (`https://auth.geuc.et/.well-known/jwks.json`, `issuer: https://auth.geuc.et`).
     - User data returned: `sub`, `email`, `name`, `member_id` / `memberId`, `member_code` / `memberCode`, and `platforms` (`role`: `USER` | `ADMIN`). *(Note: does **not** include phone or full personal details, so HR DB stores all personal/employment info.)*
     - Platform onboarding on `auth.geuc.et` is invite-only by default (Self-Registration OFF).
  2. **Email & Password:** Invite-only fallback for non-member workers (e.g., external contractors) and optional fallback for members. No public self-registration.
- **Decoupled Identity:** `users` (login credentials, `geuc_auth_sub`, `member_id`, `member_code`) is separate from `staff_profiles` (HR record), allowing seamless linking if a contractor later joins via `GEUCAuth`.

### 3.2 Dynamic Org Tree & RBAC
- **Self-Contained Org Structure:** The HR system owns and manages its own staff-to-department mapping.
- **Tree Model (`org_units`):** Self-referencing hierarchy (`parent_id`, nullable `head_staff_id`, `is_root`, `is_hr_unit`).
  - HR Admin builds the tree dynamically in the UI: Root (`Pastorial`), the 7 Level-2 functional units (including `Administration and Finance Dept` = HR), and any nested sub-departments to any depth.
  - **Bootstrap:** First Super Admin / HR Head account is seeded during initial setup.
- **Vacant Heads:** Leaving `head_staff_id` empty (`NULL`) marks a unit as vacant. Approval routing automatically skips vacant nodes and escalates to the next active head up the tree.
- **RBAC (Roles & Permissions):**
  - Separate from tree position.
  - Tree position scopes *whose* requests/reviews a head can act on (their unit + sub-units).
  - Granular system permissions (e.g., `org:manage`, `staff:write`, `payroll:run`, `payroll:approve`, `leave:final_approve`) are assigned to custom Roles by the Admin.

### 3.3 Approval Workflow & Notification Rules
- **Bottom-Up Approval (Regular Staff & Sub-Units):** `Staff` → `Sub-dept / Dept Head` → `Level 2 Functional Head` → `HR Head (Admin & Finance Dept)`.
- **Level 2 Heads Rule (No Peer Approval):** All requests submitted by **any Level 2 Functional Head** (all 7 units, including the HR Head) route directly to the **Pastor** for approval—the HR Head cannot approve requests from peers at the same level.
- **Pastor Notification & Fallback Rule:**
  - Whenever any request arrives on the **HR Head's** desk for final approval (whether from inside Admin & Finance Dept or approved & forwarded by any of the other 6 Level-2 units), the **Pastor is automatically notified** *before* the HR Head makes the decision (for consultation/oversight).
  - If the **HR Head** is vacant/unavailable, requests route to the **Pastor** for approval.
- **Top-Down Decision Alerts:** Once HR (or Pastor) approves/rejects, notifications flow back down to the requester (and intermediate heads).

---

## 4. Core Modules

1. **Auth & User Management:** `GEUCAuth` OAuth + invite-only Email/Password, JWT/session handling, user activation/deactivation.
2. **Org Tree & RBAC:** Visual/tree org builder, vacant seat handling, role & permission management.
3. **Staff Profiles & Documents:** Full personal & employment records stored in HR PostgreSQL DB (pre-filling `name`, `email`, `phone` on first `GEUCAuth` login). Tracks employment type (`full_time`, `part_time`, `contract`), job title, hire date, contract end date, emergency contacts, bank info, and uploaded documents.
4. **Leave Management:** Leave types (annual, sick, etc.), annual entitlements/balances, church holidays calendar, leave requests via the shared approval engine.
5. **Attendance Management:**
   - Twice-daily check-in: **Morning** (`9:00 AM` target, hard cutoff at lunch) and **Afternoon** (`2:00 PM` target, hard cutoff at `5:00 PM`) — windows configurable in settings.
   - **Verification:** Church Wi-Fi / Office public IP check (configurable allowlist).
   - **Field Work / Correction Requests:** Staff can submit missed check-in or off-site duty corrections through the approval workflow.
6. **Performance Reviews:** Periodic review cycles, self-evaluations + manager evaluations routed via the org tree.
7. **Payroll (Lightweight, No Bank/Accounting API):**
   - Compensation profiles per staff (salary/hourly/retainer, allowances, deductions).
   - Monthly Pay Runs (`draft` → `approved` → `paid`).
   - **Immutability:** Approved/paid payslips are frozen snapshots in the DB.
   - **Outputs:** Self-service PDF payslips for staff + CSV/Excel summary export for Finance team to execute transfers manually.
   - **Strict Isolation:** Salary data is restricted to HR/Finance roles and the individual staff member's own payslips.

---

## 5. High-Level PostgreSQL Schema (Domain Groups)

- **Auth & RBAC:** `users`, `roles`, `permissions`, `role_permissions`, `user_roles`
- **Org & Staff:** `org_units`, `staff_profiles`, `staff_documents`
- **Workflow & Notifications:** `approval_requests`, `approval_steps`, `notifications`
- **Leave:** `leave_types`, `leave_balances`, `leave_requests`, `holidays`
- **Attendance:** `attendance_settings`, `attendance_logs`, `attendance_corrections`
- **Performance Reviews:** `review_cycles`, `performance_reviews` *(Phase 3)*
- **Payroll:** `compensation_profiles`, `pay_runs`, `payslips`, `payslip_items` *(Phase 3)*

---

## 6. Open Questions & Pending Decisions

- [x] **GEUCAuth Integration Details:** Documented (`https://auth.geuc.et` — OAuth2 + PKCE, RS256 JWKS, `sub`, `email`, `name`, `member_id`, `member_code`). *Remaining setup:* register the HR platform & redirect URIs on `auth.geuc.et/admin/platforms` to get `client_id`.
- [ ] **Frontend Design System:** Share & apply the GEUC Design Token PDF when scaffolding `/apps/web`.
- [ ] **Attendance Edge Cases:** Grace periods for "Late", handling dynamic church ISP IPs, exact lunch cutoff time, and how absences/late check-ins affect Payroll.
- [ ] **Payroll Rules:** Whether to include automatic local tax/pension bracket calculations or start with Gross + Allowances − Manual Deductions; who approves Pay Runs (HR Head, Finance, or Pastor).
- [ ] **Performance Reviews:** Review frequency (quarterly/biannual/annual), rating scale, and question templates.

---

## 7. Phased Roadmap & Current Status

### Current Status
- **Phase 0 (Brainstorming & Architecture):** **Completed.** Core requirements, workflow rules, `GEUCAuth` spec, tech stack, and monorepo layout agreed.
- **Phase 1 (Foundation — In Progress):** Monorepo scaffold (`/apps/web` Next.js + `/apps/api` Express + Prisma), initial PostgreSQL schema & migration (`users`, `roles`, `permissions`, `role_permissions`, `user_roles`, `org_units`, `staff_profiles`, auth token/invite/PKCE tables), `GEUCAuth` OAuth2 PKCE + invite-only Email/Password auth module, and idempotent admin seed script are complete. Next up: Dynamic Org Tree UI + Role/Permission management + Staff Profile CRUD.

### Build Phases
- **Phase 1 — Foundation (In Progress)**
  - [x] Monorepo scaffold (`/apps/web`, `/apps/api`), TypeScript, Prisma setup
  - [x] Initial Prisma schema & migrations (Auth, RBAC, Org Units, Staff Profiles)
  - [x] `GEUCAuth` OAuth2 PKCE + Email/Password auth + Admin seed script
  - [ ] Dynamic Org Tree UI + Role/Permission management + Staff Profile CRUD
- **Phase 2 — Core Daily Operations**
  - Shared Approval Workflow Engine (tree routing, vacant skipping, Pastor & downward notifications)
  - Leave Management (types, balances, holidays, requests)
  - Attendance Management (IP-checked morning/afternoon check-ins, field-work corrections)
- **Phase 3 — Periodic HR & Finance**
  - Performance Reviews
  - Payroll (compensation profiles, pay runs, frozen PDF payslips, Finance CSV export)
