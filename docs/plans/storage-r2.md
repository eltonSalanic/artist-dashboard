# Move file storage to Cloudflare R2

> **State:** In progress: CORS on the staging bucket to add (STO-003; prod's allows `https://bandwall.app` since 2026-12-08); STO-004 and STO-005 wait until a hosted environment has files
> **Updated:** 2026-12-14
> **Task ID prefix:** `STO`
> **Source:** Imported from Claude: "Plan: move image storage to Cloudflare" (https://claude.ai/artifact/Wb6SoyxDMM7rHXZvvjxG1N)

## Goal

Attachments move from Supabase Storage to Cloudflare R2 behind an
`ObjectStorage` interface, so the next provider change is a class and an env
var. Downloads stop costing money as bands grow.

## Scope and decisions

- In scope: the storage interface, Supabase and R2 providers, per-type size
  caps, checking the bucket on save, setting up R2, copying existing files.
- Compressing images and thumbnails was the follow-up
  [compression card](https://trello.com/c/6odIAnyS), now done: see "Photos and
  thumbnails" in [storage.md](../storage.md).
- Decisions:
  - R2, not Cloudflare Images, because the bucket holds PDFs, audio and video.
  - Local dev stays on Supabase Storage (free, offline). R2 locally is possible
    with a dev bucket when testing CORS or prod behaviour. *Superseded
    2026-12-08:* local dev moved to Docker Compose Postgres, every environment
    (local included, on `bandwall-attachments-dev`) uses R2, and the Supabase
    provider and `STORAGE_PROVIDER` were removed.
  - Caps per type: images 10 MB, PDFs 25 MB, audio and video 100 MB, anything
    else 25 MB. Only images get compressed; audio, video and PDFs are already
    compressed or would lose quality.
  - Same object keys in both buckets, so the migration is a copy with no
    database change.

## Tasks

| ID | Task | State | Trello card |
|---|---|---|---|
| STO-001 | `ObjectStorage` interface, Supabase and R2 providers, `STORAGE_PROVIDER` (the Supabase provider and the variable were removed 2026-12-08; R2 is the only provider) | Testing | [STO-001/002](https://trello.com/c/qh1mFKP5) |
| STO-002 | Per-type size caps in shared, the apps and the API; `head()` check on save | Done | [STO-001/002](https://trello.com/c/qh1mFKP5) |
| STO-003 | Create R2 buckets (dev, staging, prod) and scoped tokens; a CORS policy on each bucket for its web origin | Buckets and tokens done; prod CORS done (2026-12-08); staging CORS (`https://staging.bandwall.app`) to add | [Apply CORS to the staging and prod R2 buckets](https://trello.com/c/gYFGNEim) |
| STO-004 | Copy existing files with `rclone`, verify, switch, catch-up sync | Not needed yet: no hosted environment has files | — |
| STO-005 | Empty the old bucket 30 days after the switch | Not needed yet: comes after STO-004 | — |

## Migration steps (STO-004)

1. Count what there is: `select count(*), sum(size) from "Attachment"`.
2. `rclone sync <old>:attachments r2:bandwall-attachments-prod --progress`,
   using the old bucket's S3 endpoint and access keys.
3. Check every `Attachment.storagePath` exists in R2; any missing key fails.
4. Point the API at the R2 bucket (the `R2_*` variables) and redeploy.
   `STORAGE_PROVIDER` no longer exists: R2 is the only provider.
5. Run the same sync and check again, for uploads made between 2 and 4.
6. Leave the old bucket alone for 30 days. Rolling back is switching the
   variable back and copying back anything uploaded to R2 meanwhile.
