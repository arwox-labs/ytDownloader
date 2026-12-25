# Anti-slop rules for ytDownloader

Date: 2026-12-25
Source: kint-b24 session `ses_d52f9dc9fffeIT83wpRYSrMUHd` (branch `codex/anti-slop-roadmap-2512`), `docs/agent-rules/kint/ANTI-SLOP.md`
Links: [AGENTS.md](../../AGENTS.md), [TESTING.md](../agents/TESTING.md), [TESTING-DISCIPLINE.md](../agents/TESTING-DISCIPLINE.md)

Local rule for ytDownloader. Global agent rules and configuration stay unchanged.

## Skills (installed from primary sources, MIT)

| Skill | Source and revision | Purpose |
| --- | --- | --- |
| `.agents/skills/humanizer` | blader/humanizer, 772ddef | Text editing, 35 patterns |
| `.agents/skills/no-ai-slop` | petergyang/no-ai-slop, 000650b | Detect mode: pattern, quotation, fix |
| `.agents/skills/antislop-ru` | makanaliev/antislop-ru, 3f6c952 | Russian text, bureaucratic wording, calques |
| `.agents/skills/antislop-copywriting` | miqdadbadjuber/anti-slop, 98bad56 | Text, headings, tone |
| `.agents/skills/antislop-code` | miqdadbadjuber/anti-slop, 98bad56 | Code comments, logic stays unchanged |
| `.codex/skills/ai-slop-cleaner` | local OMX | Code cleanup: duplicates, dead code, redundant wrappers |

Each source carries `LICENSE` and `SOURCE.txt` next to its `SKILL.md`. The repository `.gitignore` ignores dot-directories (`.*`), so these skills are added with `git add -f .agents .codex`.

## Mandatory text check

1. Before delivering release notes, documentation, UI strings in `translations/*.json` or instruction edits, run detect: `no-ai-slop` and `humanizer` for English text, `no-ai-slop` and `antislop-ru` for Russian translations.
2. Check the final text the reader receives, not a draft.
3. Record a check receipt in the report or passport: file or text sha, language, skill and revision, number of findings, fixes and justified exceptions (quotation, field name, code).
4. An empty report, a failed run or an edit after the check means the check did not pass; delivery stays open.
5. Treat as a defect: decorative em dashes and en dashes where the language does not require them, "it is important to note", "plays a key role", "this is not X, this is Y", cleanup intros and closing recaps, faux-insight openings, "in today's world", unsourced hedging, empty headings and sections for form, decorative emoji, bureaucratic wording, calques such as delve, seamless, tapestry, ever-evolving.

## Code

1. Before delivering code changes, review the changed files with `antislop-code` (comments) and `ai-slop-cleaner` (duplicates, dead code, redundant wrappers).
2. Treat as a defect: comments that restate the code; dead branches; guards and abstractions for a future that is not in the task; wrappers without a new responsibility; copied logic between main/renderer modules; stubs instead of implementation; a new test file where an existing spec covers the feature.
3. Project checks: `node --check <file>.js` for changed CommonJS modules; `node tests/translations-check.js` for translation changes; at most one spec file or one `-g` selector per local Playwright run, as required by [TESTING.md](../agents/TESTING.md). The full `npm test` runs only in CI on a pull request, never as an agent command.
4. Check behavior and the contract of changed functions (download flow, cancellation, format selection), not line count.

## Measurement and control

1. Once a week run detect on new English and Russian project texts and record the number of findings in the report.
2. Review the external skill list (humanizer, no-ai-slop, anti-slop, antislop-ru) at most once a month; verify license and revision before upgrading.
3. Compliance: `find .agents/skills -name SKILL.md | wc -l` returns 5; `grep -c 'Anti-slop' AGENTS.md` returns 1.
