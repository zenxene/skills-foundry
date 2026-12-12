---
name: "career-ops-plugin-apify"
description: "How to scan a job source through an Apify actor as a keyed provider."
category: coding
license: "MIT"
source_repo: "career-ops-hq/career-ops"
source_url: "https://github.com/career-ops-hq/career-ops/blob/main/plugins/apify/skill.md"
source_path: "plugins/apify/skill.md"
collected_at: "2026-12-12T10:24:42.852Z"
raw_sha256: "ca874badb2496f058df2d23d94ddc0f8489d70d6a923b5531193215b242b8879"
curated_by: rules-v1
safety_flags: ["medium:credential-access","medium:credential-access","medium:credential-access","low:external-request","low:external-request"]
---
> Safety flags (automated scan; review manually before use): medium touches credential file paths (_apify.mjs); medium touches credential file paths (index.mjs); medium touches credential file paths (SKILL.md)

# apify plugin

A keyed provider: runs an Apify actor and maps its dataset items into the
scanner. It fires ONLY on a `portals.yml` entry that sets `provider: apify` —
never via auto-detection. Put `APIFY_TOKEN` in `.env`.

## portals.yml entry

```yaml
tracked_companies:
  - name: "Indeed — VP Engineering (Chicago)"
    provider: apify
    actor: misceres/indeed-scraper
    input: { position: "VP of Engineering", location: "Chicago, IL", maxItems: 25 }
    field_map:
      title:    [positionName, title]    # array = first non-empty wins
      url:      url
      company:  [company, companyName]
      location: [location, formattedLocation]
```

## Then

`node scan.mjs` runs the provider for that entry and writes the results to the
pipeline like any other source. An optional `field_map.description` caches the
JD locally under `jds/`.

---

Source: [career-ops-hq/career-ops](https://github.com/career-ops-hq/career-ops/blob/main/plugins/apify/skill.md) · license MIT · Curated by skills-foundry rules (unified frontmatter/classification); body unchanged.
