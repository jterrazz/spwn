# ADR-034: On This Mac the app's own engine asks the owner for root, by a dialog of macOS

**Status:** Proposed
**Date:** 2026-12-15

An agent leaves the status `Proposed`; only the owner writes `Accepted`.

## Context

ADR-011 decided how a plan with an admin step gets root on a host: one `sudo -A -v` per plan, asked through an askpass program "the face draws", in a child started for that plan alone. It left the program unnamed: the engine held `const askpass = ''`, so `Host` refused every plan with an admin step on This Mac. The real macOS run of lot L2 (`setup-l2mac-proof.txt`, BUG 1, 2026-12-14) showed what that costs: Spwn cannot install Homebrew, the manager every formula and cask needs, on a Mac that lacks it, so a setup of This Mac stops at its first formula. The same run, with a test build that named an askpass, installed Homebrew's package and a formula in one plan, asked once.

The owner's ruling on admin steps stands (the product's ADR-027, 2026-12-13): the plan names each admin command and asks before the one authorization, by day only, and only for a step whose manifest says `sudo: true`.

Three questions were open: who names the program, what the program is, and what holds "never at night" once a program is named.

## Decision

- **The desktop app names the program, and it is the app's own engine.** The composition root of the engine (`app/engine/asking.ts`, `askpassOf`) names the file the process runs, every link followed, only on a Mac and only when that file is the engine inside an app's bundle (`Contents/Resources/bin/spwn-engine` of a folder named `.app`): the engine the desktop app started. It is handed down as one value (`Grounds.askpass`) to the one port of root (`rooted`). No variable of the environment, no file, no word of a call and no input of a plugin chooses it, and the bundle ships no new program.
- **An engine run from no app names none.** Started at a terminal, over ssh, or from the sources, it has no face at the screen: every plan with an admin step is refused as before, saying no face draws the question, and the engine runs no `sudo` at its start.
- **sudo starts that program with the question as its one word.** The engine's entry reads its words first: one word that opens and ends as every question of `RootPort` does is the question (`asksRoot`), and the process asks it and ends, composing nothing and opening nothing of the home. Any other words run the program as they did.
- **The question is drawn by a dialog of macOS's own**, `display dialog` of `/usr/bin/osascript` run by its absolute path with an empty environment: the question whole, as sudo handed it, every admin step and its exact command; a hidden answer; "Don't Allow" and "Allow". What the owner types is written once to sudo's pipe and kept nowhere. "Don't Allow", a closed dialog, a dialog that cannot be drawn and nobody answering within 300 s all answer nothing, which sudo reads as no password, and the plan is refused with the rights given back.
- **Never at night, at the port itself.** `Host.authorize` refuses a plan whose context holds a withheld word, the mark of a run nobody watches (`withheld`, the night's), before any child starts, whatever program is named. The Machinefile's nightly run already refused a plan with an admin step (`machinefile.night-refused`); the port now holds the same line for every caller.
- **Only the sudo mode reaches it**, unchanged: a step is an admin step only where its plugin's manifest says `sudo: true` (ADR-011), and the plan shows it (`"root": true`) under the digest the install is confirmed by.

## Consequences

- A plan with an admin step can run on the owner's Mac from the app: Homebrew's package first, then the formulae of the same plan.
- The engine of an app now runs `sudo -k` once at its start, as ADR-011 said it would once a plan can hold a ticket.
- The dialog is `osascript`'s, not a sheet of the window: it carries the app's name in its title and no icon of Spwn. A sheet drawn by the window is the desktop's to build; it replaces the program named here and nothing else.
- Touch ID answers only where the owner enabled `pam_tid` for sudo himself (ADR-011); elsewhere he types his password. Spwn never edits sudo's configuration.
- A headless Mac, reached over ssh with no app open, still cannot take an admin step. That is the ruling's "the plan asks the owner", and a far caller is refused before the port is asked.
- HYPOTHESIS (2026-12-15): `display dialog` run by the child of a plan of the app's engine is drawn in the owner's session, and sudo reads its answer. The fakes prove the order, the words and every refusal; the one read that settles it is the pending acceptance case "One plan with two admin steps asks the owner once" (`specs/acceptance/README.md`), run by hand from the app in a throwaway macOS guest with a logged-in session.
