# Marketplace 清单检查报告（2026-12-23）

生成器 `scripts/marketplace.mjs` 从 `catalog.json`（唯一真源）派生两份清单，
不手工维护第二套数据；catalog 更新后重跑 `node scripts/marketplace.mjs`。

- `.agents/plugins/marketplace.json`（Codex）：130 条，git-subdir 指向原仓 skill 目录
- `.claude-plugin/marketplace.json`（Claude Code）：130 条，`strict:false` + `skills[]`
  skill-bundle 形式（原仓无 plugin.json 时官方支持的声明方式）

## 同名冲突：无

131 条 catalog 名称全部唯一、全部 kebab-case，无同名互相替换/被拒绝条目。

## 无法收录：1 条

| 条目 | 来源 | 原因 | 建议 |
|---|---|---|---|
| gstack | garrytan/gstack `SKILL.md`（仓库根） | git-subdir 必须指向子目录，根目录插件表达不了 | 排除；或改用 `url` 源指向整仓（会把整个 gstack 仓当插件，语义不同，需单独裁决） |

## 警告：5 条（已收录，安装后可能不被发现）

- `career-ops-plugin-apify/gmail/notion`、`h1b-sponsor`：原仓文件名为小写
  `skill.md`，非标准 `SKILL.md`，大小写敏感的加载器可能不发现。
- 上述三条 + `design-taste-frontend`（目录 `taste-skill`）：目录名与 skill 名
  不一致，Claude 注册名为 `<清单名>:<frontmatter 名>`，与清单名不同。

## 边界（未验证）

- 未在真实 Codex / Claude Code 中实际安装验证；Codex 侧 git-subdir 指向
  无 `.codex-plugin/plugin.json` 的 skill 目录，依赖其「supported skill
  packages」支持，未实测。
- 条目未 pin ref/sha，安装取原仓默认分支最新版，与 catalog 采集时版本
  可能漂移；pin 需 catalog 记录采集 commit（当前未记录）。
- 两份清单以压缩 JSON（无缩进）输出：30,815 B / 65,161 B。Codex 清单
  已低于云端单文件推送上限 36,638 B；Claude 清单仍超上限（description
  字段占约 33 KB），推送时单独处理。
- 仓内既有文件未改动；`node scripts/check.mjs` 通过。
