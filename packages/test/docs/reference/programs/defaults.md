# defaults

`defaults read` of the login window, as far as a case has said what it answers: the account the Mac logs in at its start, on a line of its own. A Mac that logs no account in is refused: macOS says so with the moment and the process it printed from, which no case can hold. What it reads of a machine is that account.

Runs on macos.

## Scenarios

- `defaults read /Library/Preferences/com.apple.loginwindow autoLoginUser`: attested on macos

## Cases

### login-user

the account a Mac logs in at its start, read from its login window, on a line of its own

Case file: `programs/defaults/cases/login-user.spec.yaml`

- Runs on macos.
- Environment: `HOME=$WORKDIR`.

Run 1: `defaults read /Library/Preferences/com.apple.loginwindow autoLoginUser`, which answers exit 0.

Standard output:

```text
admin
```

Status:

- macos: attested by runner `a896dda8` on macOS 26.6.2, at 2026-12-23T23:40:56Z
