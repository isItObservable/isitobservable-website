---
title: "Content Recycler — demo PR path validation"
subline: "Automated demo PR opened by the ContentRemixer recycler via the owner PAT. **Draft** — not built, not published; safe to close."
date: 2026-12-29
author: Henrik
draft: true
---

This file was created by the **ContentRemixer** content-recycler as a **live demo-path validation** (ISI-8661), with explicit board go-ahead.

It exercises the real recycler PR assembler path — `ref → blob → tree → commit → ref` then `POST /pulls` — against `isItObservable/isitobservable-website` using the owner PAT, proving the demo PR path works today with no App-token migration.

`draft: true` means this entry is **not built and not in the API**, so nothing is published even if this PR is merged. Close or merge at will.