# ADR-035: On This Mac the app's own engine asks the owner for root, by a dialog of macOS

**Status:** Proposed
**Date:** 2026-12-15

## Context

A plan with an admin step gets root on a host by one `sudo -A -v`, asked through an askpass program ([ADR-011](011-root-on-a-host-is-one-sudo-authorization-per-plan-given-back-at-its-end.md)). Something must name that program, draw the question, and hold that no admin step runs at night. Installing Homebrew, which every formula and cask needs, is such a step.

## Decision

- **The program is the app's own engine.** The composition root of the engine (`apps/engine/asking.ts`) names the file the process runs, every link followed, only on a Mac and only when that file is the engine inside an app's bundle. No variable of the environment, no file, no word of a call and no input of a plugin chooses it, and the bundle ships no other program for it.
- **An engine run from no app names none.** Started at a terminal, over ssh, or from the sources, it has no face at the screen: every plan with an admin step is refused, and the engine runs no `sudo` at its start.
- **sudo starts that program with the question as its one word.** The engine's entry reads its words first: one word that opens and ends as every question of the port does is the question, and the process asks it and ends, composing nothing and opening nothing of the home.
- **The question is drawn by a dialog of macOS's own**, `display dialog` of `/usr/bin/osascript` run by its absolute path with an empty environment: every admin step and its exact command, a hidden answer, "Don't Allow" and "Allow". What you type is written once to sudo's pipe and kept nowhere. "Don't Allow", a closed dialog, a dialog that cannot be drawn and no answer in time all refuse the plan.
- **Never at night, at the port itself.** The port refuses a plan run with nobody watching before any child starts, whatever program is named.
- **Only the sudo mode reaches it**: a step is an admin step only where its plugin's manifest says `sudo: true`, and the plan shows it under the digest it is confirmed by.

## Consequences

- A plan with an admin step can run on your Mac from the app: Homebrew's package first, then the formulae of the same plan.
- The engine of an app runs no `sudo` itself. Only the child of a plan does ([ADR-011](011-root-on-a-host-is-one-sudo-authorization-per-plan-given-back-at-its-end.md)).
- The dialog carries the app's name in its title and no icon of Spwn.
- Touch ID answers only where you enabled `pam_tid` for sudo yourself. Elsewhere you type your password.
- A headless Mac, reached over ssh with no app open, cannot take an admin step.
- That the dialog is drawn in your session, and that sudo reads its answer, is not proved yet. The case that settles it is [pending](../../specs/acceptance/README.md), to be run by hand from the app in a throwaway macOS guest.
