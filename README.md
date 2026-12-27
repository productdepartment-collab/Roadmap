# Roadmap

A read-only page that shows what the product team is working on and where department requests stand.

- The page reads `site/data/board.enc.json`, which is encrypted and opens only with the team passphrase.
- Each update arrives as `data-in/board.sealed.json`, sealed with `scripts/seal-public.pem`. The workflow opens it with the `SEAL_PRIVATE_KEY` secret and re-encrypts it with the `SITE_PASSPHRASE` secret. Nothing readable is ever committed.
- `scripts/check.mjs` rejects updates that contain email addresses or long numbers.

## Setup

1. Settings › Secrets and variables › Actions: add `SEAL_PRIVATE_KEY` and `SITE_PASSPHRASE`.
2. Settings › Pages › Source: **GitHub Actions**.

To change the passphrase, update `SITE_PASSPHRASE` and run **Actions › Publish updates › Run workflow**.
