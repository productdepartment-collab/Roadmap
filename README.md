# Roadmap

A read-only roadmap site. Everything in `site/data/` is encrypted and opens only with the team passphrase.

## Setup

1. Settings › Secrets and variables › Actions: add `SITE_PASSPHRASE`, `JIRA_EMAIL`, `JIRA_API_TOKEN`, `JIRA_SITE` and `JIRA_CLOUD_ID`.
2. Settings › Pages › Source: **GitHub Actions**.
3. Upload the encrypted plan file as `site/data/intent.enc.json`.

Jira refreshes every night and on every upload. To refresh now: Actions › Refresh Jira and deploy › Run workflow.

## Notes

- Use a Jira token with scopes, limited to `read:jira-work`.
- The deploy refuses any unencrypted `.json` in `site/data/`.
- Change the passphrase when someone leaves, then upload a fresh plan file made with it.
