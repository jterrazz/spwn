# Architecture trials

The specimens of the trials that settled the architecture panel's open hypotheses, kept because a later lot runs them again; what each one found is [the trials page](../../../docs/reference/rework-trials.md).

| Specimen                      | Trial      | Run it                                                                                                 |
| ----------------------------- | ---------- | ------------------------------------------------------------------------------------------------------ |
| `go-tool.sh`                  | 1, 7       | `bash go-tool.sh <work dir> [golangci config ...]`                                                     |
| `go-brick.sh`                 | 7          | `bash go-brick.sh <dir>`, the Go brick the two scripts above and below lay                             |
| `typescript-workspace.sh`     | 3, 4, 5, 6, 7 | `bash typescript-workspace.sh <clone of package-typescript> <work dir> [specimen ...]`              |
| `go-mutation-by-stories.py`   | 8          | `python3 go-mutation-by-stories.py machines <gremlins> settings/judge.go usecases/settings`            |
| `legacy-move.sh`              | 9          | `bash legacy-move.sh`, at the root of a clean clone                                                    |
| `rebase-across-the-move.sh`   | 9          | `bash rebase-across-the-move.sh <clone> legacy-move.sh <log dir> [branch]`                             |
| `world-families.py`           | 10         | `python3 world-families.py machines/specs/usecases`                                                    |

Every script works on a Linux host with the repository's Go and Node versions, in a work directory outside the checkout; `go-mutation-by-stories.py` and `legacy-move.sh` rewrite the clone they are pointed at, so they run on a disposable one.
