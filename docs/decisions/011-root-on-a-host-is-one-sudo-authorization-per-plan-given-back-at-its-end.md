# ADR-011: Root on a host is one sudo authorization per plan, given back at its end

**Status:** Proposed
**Date:** 2026-11-30

## Context

The owner ruled how a plan with an admin step gets root (`rework/DECISIONS.md`, "2026-11-30, admin rights on hosts", option A). In a guest Spwn made, whose user `admin` is locked down, the engine runs `sudo -n` itself and asks nothing. On a host, his Mac or a Mac he adds, the plan lists its admin steps up front and asks macOS once, by Touch ID or password, for that plan alone. Nothing is kept: no root helper stays installed, no rule of sudo is edited, and no password is stored.

Three ways reach root on a host without installing anything:

- `sudo -A`, with an askpass program the face draws. `sudo -A -v` asks once and leaves a ticket. Every admin step then runs behind `sudo -n`, in the plan's own order between the steps that run as the user, and `sudo -k` takes the ticket away. The password crosses the askpass pipe once and is never kept. Touch ID answers only where the owner enabled `pam_tid` for sudo himself, an edit Spwn never makes.
- The Authorization Services prompt, which macOS draws and which offers Touch ID. Running a step as root from it is `AuthorizationExecuteWithPrivileges`, deprecated since macOS 10.7, or a privileged helper blessed by `SMJobBless` (deprecated) or registered by `SMAppService`. A helper stays installed, which the ruling refuses.
- `osascript` with `do shell script … with administrator privileges`. macOS draws the prompt, and the program never sees the password. But the authorization lives in that one `osascript` process, so asking once means running every admin step of the plan in one script, out of the plan's order. Every other `osascript` asks again.

Without a terminal, sudo keys its ticket to the process that ran it, its parent. A ticket the engine held would serve every later run of sudo by the engine, for as long as it lasts.

## Decision

On a host, the one port `RootPort` of `core/engine/system` asks `sudo -A -v` once per plan, before the plan's first step. It never does so in the engine: each plan with admin steps starts one short-lived child, `spwn-next internal root-plan`, which asks, runs the plan's admin steps in order and exits, so the ticket is keyed to that child and dies with it.

- The question names every admin step of the plan and its exact command, word by word. The child builds it from the steps it will run, and runs those alone, word for word.
- Each admin step runs behind `sudo -n --`, which never asks and reads the program as a program whatever it says. A program that opens with `-` is no name by ADR-003's rule, and refuses the plan.
- The child runs `sudo -k` on every way out: its end, a refusal, a failure, and a signal.
- The engine runs `sudo -k` once when it starts, for a ticket a killed child may have left, and only once a plan with an admin step can run on This Mac (`core.RootOnThisMac`): where no face names the program that asks, no child ever took a ticket, and the engine runs no `sudo` at all.
- One plan holds root at a time; another waits for it to end.
- A refusal gives back whatever was given, and the plan refuses before its first step.

In a guest, the same port runs `sudo -n --` over the machine's own run, and only where the machine's record says Spwn made it. That record is the host's: whether Spwn made a machine is never read from inside the guest, which could write it. With no record, the port refuses.

A step is an admin step only where the manifest of its plugin says `sudo: true`, for its app or for the method that installs it (`App.Root`). A step's own claim grants nothing: the engine refuses every claim of root from an extension or an effect, which no manifest vouches for, and the proof of an effect refuses a claim its manifest does not back. A step that is no admin step and runs `sudo`, `doas`, `pkexec`, `su` or `osascript` is refused too.

An extension declares the plans it needs root for in `Admin`, under the grant `run-as-root`, as a manifest says `sudo: true`, and asks for one by its name through its handle (`Machine.Root`): the engine alone runs it through `RootPort`, one authorization for its steps and the steps that take them back, and the extension never holds nor runs a step as root, its own plans still refused any claim of root.

The rule W-01 holds the port to being the only way: sudo is spelled to run it only in the port's adapters, `core/engine/system/internal/infrastructure/root/`.

## Consequences

- The ticket lives as long as the child, and no longer than sudo's timeout. An admin step past the ticket's life fails behind `sudo -n` rather than asking a second time.
- Touch ID is not offered unless the owner enabled it for sudo himself. If he wants it everywhere, `osascript` is the way, and a plan then runs its admin steps as one batch. That is a question for the owner, not taken here.
- The askpass is named by the desktop app alone, its own engine, which draws the question by a dialog of macOS ([ADR-034](034-on-this-mac-the-apps-own-engine-asks-the-owner-for-root-by-a-dialog-of-macos.md)); an engine run from no app names none, so every admin step on such a host is refused. No brick keeps the record that Spwn made a guest, so every admin step in a guest is refused too. No brick plans a plugin's app by its methods yet, so no admin step reaches the port at run time.
- HYPOTHESIS (2026-11-30): on macOS, sudo without a terminal keys its ticket to the parent process, so a ticket the child takes serves neither the engine nor any other process, and `sudo -k` run by the engine at its start invalidates a ticket keyed to a child that was killed. The one read that settles both is the pending acceptance case "One plan with two admin steps asks the owner once" (`specs/acceptance/README.md`), run by hand on a real host in a throwaway macOS guest. Nothing runs sudo on the owner's Mac before it.
