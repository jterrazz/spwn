# ADR-011: Root on a host is one sudo authorization per plan, given back at its end

**Status:** Proposed
**Date:** 2026-11-30

## Context

The owner ruled how a plan with an admin step gets root (`rework/DECISIONS.md`, "2026-11-30, admin rights on hosts", option A). In a guest Spwn made, whose user `admin` is locked down, the engine runs `sudo -n` itself and asks nothing. On a host, his Mac or a Mac he adds, the plan lists its admin steps up front and asks macOS once, by Touch ID or password, for that plan alone. Nothing is kept: no root helper stays installed, no rule of sudo is edited, and no password is stored.

Three ways reach root on a host without installing anything:

- `sudo -A`, with an askpass program the face draws. `sudo -A -v` asks once and leaves a ticket. Every admin step then runs behind `sudo -n`, in the plan's own order between the steps that run as the user, and `sudo -k` takes the ticket away. The password crosses the askpass pipe once and is never kept. Touch ID answers only where the owner enabled `pam_tid` for sudo himself, an edit Spwn never makes.
- The Authorization Services prompt, which macOS draws and which offers Touch ID. Running a step as root from it is `AuthorizationExecuteWithPrivileges`, deprecated since macOS 10.7, or a privileged helper blessed by `SMJobBless` (deprecated) or registered by `SMAppService`. A helper stays installed, which the ruling refuses.
- `osascript` with `do shell script … with administrator privileges`. macOS draws the prompt, and the program never sees the password. But the authorization lives in that one `osascript` process, so asking once means running every admin step of the plan in one script, out of the plan's order. Every other `osascript` asks again.

## Decision

On a host, the one port `Root` of `core/engine/system` asks `sudo -A -v` once per plan, before the plan's first step. Its question names every admin step of the plan. Each admin step then runs behind `sudo -n`, which never asks. `sudo -k` ends the authorization when the plan ends, whether the plan succeeded, failed or was interrupted. A refusal gives back whatever was given, and the plan refuses before its first step.

In a guest, the same port runs `sudo -n` over the machine's own run, and only where the machine's record says Spwn made it. Everywhere else it is refused.

The rule W-01 holds the port to being the only way: sudo is spelled to run it only in the port's adapters, `core/engine/system/internal/infrastructure/root/`.

## Consequences

- The host's ticket is sudo's own, which holds for five minutes by default and which another run of sudo by the same user could use while it lasts. A plan ends it with `sudo -k`. One that dies before its end leaves the ticket until sudo's timeout, and no longer.
- An admin step past the ticket's life fails behind `sudo -n` rather than asking a second time.
- Touch ID is not offered unless the owner enabled it for sudo himself. If he wants it everywhere, `osascript` is the way, and a plan then runs its admin steps as one batch. That is a question for the owner, not taken here.
- How long the ticket lasts on macOS, whether it is keyed to the engine's process, and how the askpass the window draws reads are owed by the pending acceptance case "One plan with two admin steps asks the owner once" (`specs/acceptance/README.md`). Nothing runs sudo on the owner's Mac before that case runs, by hand, in a throwaway macOS guest.
