---
name: "hackernews-frontpage"
description: "Scrape the Hacker News front page (titles, points, comment counts)."
category: coding
license: "MIT"
source_repo: "garrytan/gstack"
source_url: "https://github.com/garrytan/gstack/blob/main/browser-skills/hackernews-frontpage/SKILL.md"
source_path: "browser-skills/hackernews-frontpage/SKILL.md"
collected_at: "2026-12-14T15:39:19.267Z"
raw_sha256: "1a4e91d00ffdbdd38d2dc2986cf764b6d7d4d9348fdce19f2c60e92fa4a564da"
curated_by: rules-v1
safety_flags: ["medium:credential-access","medium:dangerous-command","low:external-request","low:external-request","low:external-request","low:external-request","low:external-request"]
---
> Safety flags (automated scan; review manually before use): medium touches credential file paths (_lib/browse-client.ts); medium dynamic code execution (eval/exec) (script.ts)

# Hacker News front-page scraper

Scrapes the Hacker News (`news.ycombinator.com`) front page and returns the
top 30 stories as JSON. Each story has its rank, title, link URL, point count,
and comment count.

## Usage

```
$ $B skill run hackernews-frontpage
{
  "stories": [
    { "rank": 1, "title": "...", "url": "...", "points": 412, "comments": 87 },
    ...
  ],
  "count": 30
}
```

## How it works

1. Navigates to `https://news.ycombinator.com` via the daemon.
2. Reads the page HTML.
3. Parses each story row (HN's stable `tr.athing` structure) into a typed
   `Story` record.
4. Emits a single JSON document on stdout.

## Why this is the reference skill

`hackernews-frontpage` is the smallest interesting browser-skill: no auth,
stable HTML, deterministic output, file-fixture-friendly. Every Phase 1
component (SDK, scoped tokens, three-tier lookup, spawn lifecycle) is
exercised by `$B skill run hackernews-frontpage` and the bundled
`script.test.ts`.

When the HN HTML rotates and our selectors break, the test fails against the
captured fixture before users notice. That's the point.

---

Source: [garrytan/gstack](https://github.com/garrytan/gstack/blob/main/browser-skills/hackernews-frontpage/SKILL.md) · license MIT · Curated by skills-foundry rules (unified frontmatter/classification); body unchanged.
