# Operations

## First-time GitHub setup

1. Create a new GitHub repository (suggested name `skills-foundry`); do not
   initialize it with a README/license (both already exist locally).
2. Push the local directory:
   ```bash
   cd skills-foundry
   git init && git add -A && git commit -m "feat: skills-foundry skeleton (collect/curate/check/automation)"
   git branch -M main
   git remote add origin https://github.com/<your-account>/skills-foundry.git
   git push -u origin main
   ```
3. Enable daily automation: in the repository web UI, create the file
   `.github/workflows/daily.yml` and paste in the full contents of
   `docs/workflow-daily.yml`. From then on it collects, curates, and commits back
   daily at 01:17 UTC (09:17 Beijing time); you can also run it manually from the
   Actions tab (Run workflow, with an adjustable collection limit for that run).
4. (Optional) LLM curation: repository Settings -> Secrets and variables -> Actions
   -> New repository secret, create `LLM_API_KEY`; for a non-OpenAI endpoint also
   add the variables `LLM_BASE_URL` (OpenAI-compatible base URL) and `LLM_MODEL`.
   The key goes only into Secrets, never into code or chat.

## Day to day

- Browse new skills in the README catalog section or `catalog.json`;
  `status: curated` skills live in `skills/<category>/<name>/` — copy the whole
  directory into your agent's skills directory to use one.
- Flagged skills (medium safety flags): read the body manually before use and
  confirm the commands/links are acceptable.
- `quarantined` (high flags) / `raw-only` (no license or non-permissive license):
  not distributed. After confirming a false positive manually, adjust the scan
  rules in `scripts/lib.mjs` or the license allowlist in `config.json`, then re-run
  curate — the gates have no per-item backdoor.
- Fix a classification/description: edit `data/overrides.json`
  (key `"owner/repo:path"`), then re-run `npm run curate`.
- Tune collection criteria: the `collect` section of `config.json` (active days,
  minimum stars, daily limit, per-file size cap, etc.).

## Troubleshooting

- Collection hits API 403/rate limits: normal without a token; the script falls
  back to the git transport automatically. Inside Actions the built-in token
  avoids this.
- A repo is skipped after a collection failure: other repos are unaffected; check
  the `! owner/repo collection failed` log line for the reason (timeout / no
  qualifying SKILL.md / over the size cap).
- check fails: follow the ERROR lines. A raw hash mismatch means `raw/` was edited
  by hand — raw is an immutable archive, so restore the original text and make
  fixes via overrides or by re-running collect.
