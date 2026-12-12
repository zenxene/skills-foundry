# 操作说明

## 首次上 GitHub

1. 在 GitHub 新建仓库（建议名 `skills-foundry`），不要勾选初始化 README/license（本地已有）。
2. 把本地目录推送上去：
   ```bash
   cd skills-foundry
   git init && git add -A && git commit -m "feat: skills-foundry 骨架（收集/改造/校验/自动化）"
   git branch -M main
   git remote add origin https://github.com/<你的账号>/skills-foundry.git
   git push -u origin main
   ```
3. 启用每日自动化：在仓库网页新建文件 `.github/workflows/daily.yml`，把 `docs/workflow-daily.yml` 的内容整段粘贴进去提交。此后每日北京时间 09:17 自动收集+改造+回提交，也可在 Actions 页手动 Run workflow（可调本次收集上限）。
4. （可选）LLM 改造：仓库 Settings → Secrets and variables → Actions → New repository secret，建 `LLM_API_KEY`；如用非 OpenAI 端点，再在 Variables 建 `LLM_BASE_URL`（OpenAI 兼容地址）和 `LLM_MODEL`。key 只进 Secrets，绝不写进代码或聊天。

## 日常

- 看新技能：README 目录段或 `catalog.json`；`status: curated` 的在 `skills/<category>/<name>/`，整目录复制到 agent 技能目录使用。
- ⚠ 待复核（medium 标记）：使用前人工看正文，确认命令/外链可接受。
- `quarantined`（high 标记）/ `raw-only`（无 license 或非宽松 license）：不分发。人工确认是误报后，调整 `scripts/lib.mjs` 扫描规则或 `config.json` 的 license 白名单，再重跑 curate——门禁不设单条后门。
- 修正分类/描述：编辑 `data/overrides.json`（键 `"owner/repo:路径"`），重跑 `npm run curate`。
- 调收集口径：`config.json` 的 `collect` 段（活跃天数、最低 stars、每日上限、单文件大小等）。

## 故障排查

- 收集报 API 403/限流：无 token 时正常现象，脚本自动降级 git 通道；Actions 内有内置 token，不受影响。
- 某仓库收集失败被跳过：不影响其余仓库，看日志 `! owner/repo 收集失败` 原因（超时/无合格 SKILL.md/超大小上限）。
- check 失败：按 ERROR 行处理；raw hash 不一致说明 raw/ 被手动改动——raw 是不可变存档，应恢复原文，修正走 overrides 或重跑 collect。
