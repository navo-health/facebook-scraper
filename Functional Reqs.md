# Requirements Input — FB Group Aggregator (Private Groups, Human-in-the-Loop)

This document captures the product + technical requirements for a unified dashboard that aggregates posts from three specific private Facebook groups using a "human-in-the-loop" browser session (remote debugging), rather than the deprecated official API.

---

## 1) Project Overview

- Name: FB Group Aggregator (Private Groups)
- Objective: Consolidate posts from 3 private FB groups into a single live dashboard.
- Key constraint: Avoid deprecated/limited official APIs; keep the user's FB account safe by using an active, manually-authenticated session.

---

## 2) Functional Requirements

- Multi-Group Monitoring
  - Poll 3 private groups in parallel.
  - Architecture should allow adding ~2-3 more groups without a rewrite.

- Data Extraction (per post)
  - Post text/content
  - High-resolution image(s) when present
  - Timestamp
  - Direct permalink URL ("View on FB")

- Image Persistence
  - Download images and host locally to prevent expiration of fbcdn links.
  - Serve images from a local/static path (e.g., `/images/{post_id}_{n}.jpg`).

- Deduplication
  - Dashboard must show unique posts only (no duplicates on refresh).
  - Dedup key: `post_id` extracted from permalink (preferred) or a stable surrogate if needed.

- Live Dashboard
  - Web UI auto-updates when new data is found (WebSocket/SSE or polling a backend endpoint).
  - Default view: latest 20 posts across all monitored groups.

---

## 3) Non-Functional Requirements

- Stealth & Safety (Human-in-the-Loop)
  - Use a manually launched Chrome session with the user logging in.
  - Avoid headless/bot-like behavior; include randomized waits and minimal interactions.

- Performance
  - New posts should appear on the dashboard within just 1 minute of being posted.

- Scalability
  - Support increasing monitored groups (e.g., 3 -> 5/6) by adding configuration, not restructuring the system.

---