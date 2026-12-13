# library

The Library's five launch jobs, written as the store will hold them before the code reads them: each a Machinefile of a profession agents take over, the whole computer that agent needs, with the plugins it names, the skills of its trade and the checks that say it is in order. What the code refuses of them is the backlog of the setup lots.

## The tree

```text
machinefiles/   one job per file: its system and size, its tags (its sector first), its plugins, its checks, its sign-ins
packs/          agent-base, what every job starts from
plugins/        the tools, skills and checks the jobs name that the store does not hold yet, each a file of its own
```

Every file names the others by their Library name, `'@spwn/<name>'`, as a file of the store. A name that is a file here is one of these drafts; any other is a plugin the store already ships (`git`, `gh`, `docker`, `uv`, `rtk`, `agent-browser` and their like), which the setup lots rewrite in place.

## Plugins

A tool names itself once per package manager under `from:`, and the machine's chain says which one installs it; a pin is a `version:` on the app or on the Machinefile's entry, with `via:` for its manager. A trade's skills are a plugin of skills alone, each taken from its repository at one commit (`repo`, `path`, `commit`), so a machine never reads a moving branch. A check is a read: the values it answers, the command that reads it, and the sentence that fixes it; the Machinefile says the value it expects.

| Plugin                                                                                       | Gives                                                                         |
| -------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------- |
| `claude-code`                                                                                | the agent that does the job                                                   |
| `node`, `ffmpeg`, `fonts`, `duckdb`, `jupyterlab`, `postgresql-client`                       | tools, each by its managers                                                   |
| `libreoffice`, `poppler`, `tesseract`                                                        | spreadsheets, PDFs and OCR                                                    |
| `hyperframes`, `hyperframes-chrome`, `hyperframes-quiet`                                     | HyperFrames 0.10.41 with its skills, its render Chrome, and its telemetry off |
| `remotion-skills`                                                                            | Remotion's skills                                                             |
| `developer-skills`, `support-skills`, `analyst-skills`, `bookkeeper-skills`, `office-skills` | the skills of each trade                                                      |
| `disk-used`, `clock-synced`, `disk-encrypted`                                                | checks alone                                                                  |

## HyperFrames and its telemetry

HyperFrames sends usage telemetry unless told not to, and its main skill asks the agent to send a usage note. A work machine makes no such call by surprise, so `hyperframes-quiet` turns it off on purpose, both ways HyperFrames documents: `hyperframes telemetry disable`, written in its config, and `HYPERFRAMES_NO_TELEMETRY=1` on every login shell. Beside it, `HYPERFRAMES_NO_UPDATE_CHECK=1` stops the self-update that would move the pinned version, and `HYPERFRAMES_SKIP_SKILLS=1` stops `init` from installing skills of its own, since the machine gives them pinned. The check `hyperframes-telemetry` reads the state HyperFrames reports.

## Secrets

None lives here. A token is granted to the machine from the host's vault by its name (`vault:github-token`, `vault:claude-token`, `vault:warehouse-readonly`); a sign-in to a help desk, an accounting package or a bank is the person's, guided by the plan and checked after.

## Licences

Every skill repository named is Apache-2.0 or MIT (HyperFrames, anthropics/knowledge-work-plugins, the skills of anthropics/skills named here, obra/superpowers), except `remotion-dev/skills`, which declares none; Remotion itself is free for individuals and small companies and asks a company licence above a size. That licence is read before the video editor is offered to a company.
