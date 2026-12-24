# ADR-011: Root on a host is one sudo authorization per plan, given back at its end

**Status:** Proposed
**Date:** 2026-11-30

## Context

A plan can hold an admin step. In a guest Spwn made, the engine runs `sudo -n` and asks nothing. On a host, your Mac or a Mac you add, the plan lists its admin steps up front and asks once, for that plan alone. Nothing is kept: no root helper stays installed, no rule of sudo is edited, and no password is stored.

Three ways reach root on a host without installing anything:

- `sudo -A`, with an askpass program. `sudo -A -v` asks once and leaves a ticket, every admin step runs behind `sudo -n` in the plan's own order, and `sudo -k` takes the ticket away. Touch ID answers only where you enabled `pam_tid` for sudo yourself, an edit Spwn never makes.
- The Authorization Services prompt. Running a step as root from it is deprecated, or needs a privileged helper that stays installed.
- `osascript` with administrator privileges. The authorization lives in that one process, so asking once means running every admin step in one script, out of the plan's order.

Without a terminal, sudo keys its ticket to the process that ran it. A ticket the engine held would serve every later run of sudo by the engine, for as long as it lasts.

## Decision

On a host, the one port of root in `core/engine/system` asks `sudo -A -v` once per plan, before the plan's first step. It never does so in the engine: each plan with admin steps starts one short-lived child, `spwn-engine internal root-plan`, which asks, runs the plan's admin steps in order and exits, so the ticket dies with it.

- The question names every admin step of the plan and its exact command, word by word. The child runs those alone.
- Each admin step runs behind `sudo -n --`, which never asks. A program that opens with `-` is no name by [ADR-003](003-a-name-that-reaches-root-or-a-path-is-checked-by-one-rule.md), and refuses the plan.
- The child runs `sudo -k` on every way out: its end, a refusal, a failure, and a signal.
- The engine runs `sudo -k` once when it starts, for a ticket a killed child may have left, and only where a plan with an admin step can run on This Mac. An engine that names no program to ask runs no `sudo` at all.
- One plan holds root at a time. Another waits for it to end.
- A refusal gives back whatever was given, and the plan refuses before its first step.

In a guest, the same port runs `sudo -n --` over the machine's own run, and only where the machine's record says Spwn made it. That record is the host's, never read from inside the guest, which could write it.

A step is an admin step only where the manifest of its plugin says `sudo: true`. A step's own claim grants nothing. A step that is no admin step and runs `sudo`, `doas`, `pkexec`, `su` or `osascript` is refused.

An extension declares the plans it needs root for under the grant `run-as-root` and asks for one by its name through its handle. The engine alone runs it through the port, one authorization for its steps and the steps that take them back. The extension never holds nor runs a step as root.

Rule W-01 holds the port to being the only way: sudo is spelled only in the port's adapters, `core/engine/system/internal/infrastructure/root/`.

## Consequences

- An admin step past the life of the ticket fails behind `sudo -n` rather than asking a second time.
- The program that asks is the app's own engine ([ADR-035](035-on-this-mac-the-apps-own-engine-asks-the-owner-for-root-by-a-dialog-of-macos.md)). An engine run from no app names none, so every admin step on such a host is refused.
- That a ticket the child takes serves no other process, on macOS and without a terminal, is not proved yet. The case that settles it is [pending](../../specs/acceptance/README.md), to be run by hand in a throwaway macOS guest.
