# gh

GitHub's own program, `gh`, as far as a case has said what it answers: `api user --jq .login`, the account the token of its file is taken as. With no file it asks to be signed in and exits 4; a token GitHub refuses is a 401, GitHub's own answer on stdout, and exits 1; a token the state says GitHub takes prints its account. It reads nothing of a machine it writes.

Runs on ubuntu-24.04 and macos.

## Scenarios

- `gh api user --jq .login`: unattested on ubuntu-24.04, attested on macos

## Cases

### refused

a token GitHub no longer takes is a 401, and gh exits 1

Case file: `programs/gh/cases/refused.spec.yaml`

- Runs on ubuntu-24.04 and macos.
- Ground: `./__fixtures__/refused/`, which lays `.config/gh/hosts.yml` as the home.
- Environment: `HOME=$WORKDIR`.

Run 1: `gh api user --jq .login`, which answers exit 1.

Standard output (␍ is a carriage return) (with no final newline):

```text
{␍
  "message": "Bad credentials",␍
  "documentation_url": "https://docs.github.com/rest",␍
  "status": "401"␍
}
```

Standard error:

```text
gh: Bad credentials (HTTP 401)
```

Status:

- ubuntu-24.04: pending, no real run attested it
- macos: attested by runner `45d75526` on macOS 26.6.2, at 2026-12-24T12:16:04Z

### signed-out

with no sign-in kept, the account of the token is asked to be signed in first, and gh exits 4

Case file: `programs/gh/cases/signed-out.spec.yaml`

- Runs on ubuntu-24.04 and macos.
- Environment: `HOME=$WORKDIR`.

Run 1: `gh api user --jq .login`, which answers exit 4.

Standard error:

```text
To get started with GitHub CLI, please run:  gh auth login
Alternatively, populate the GH_TOKEN environment variable with a GitHub API authentication token.
```

Status:

- ubuntu-24.04: attested by runner `dfbf8c51` on Ubuntu 24.04.5 LTS, at 2026-12-21T21:52:38Z
- macos: attested by runner `a896dda8` on macOS 26.6.2, at 2026-12-23T23:40:56Z
