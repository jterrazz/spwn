# ADR-105: macOS approvals have one owner, the engine's approvals table

**Status:** Proposed
**Date:** 2026-11-26

## Context

Spwn needs consents only macOS gives: Local Network for every dial to a VM and to a Mac nearby, a login item, notifications, Touch ID. Each was read where it was first needed, in its own language: the Local Network datagram in `wire`, its timing in `engine/process`, its words in `machines`, the engine's login job read in `platform/darwin`, the window's login item in its Rust shell, the menu bar's notifications in Swift. So no surface could say, in one place, what Spwn has and what it lacks, and the owner was told, or not, by whichever part met the refusal first. He asked for one onboarding, the same list in Settings, and the code that knows each consent in one place, so he is told once (2026-11-26).

"Permission" is already a file's mode in the catalog (`permissions`), "grant" is the vault's and "need" an app's; "approve" is the Local Network word the words already use. The owner chose the name "Approvals" (2026-11-26).

## Decision

- **One family owns every approval: `approvals`.** An approval is macOS's consent to Spwn, which Spwn can ask for and read but never give itself. The family holds the closed table (`approvals.ID`): each row's sentence, whether Spwn needs it, the closed states it reads in, and one probe per approval behind its contract, a macOS adapter and a fake over the world. Today the engine's Go holds no read of an approval outside the family but the datagram's definition in `platform/local` and the two cgo files of `platform/darwin` the family will wrap, which the rule `approvals-owned` names one by one and which only shrink; the window's Rust and the menu bar's Swift still read and ask for their own consents, and lots A6 and A10 move them in, after which no file outside the family reads an approval.
- **Local Network is its first row.** Its probe is the mDNS datagram ADR-056 chose, moved whole into `approvals/adapter/macos`, and the age of a refusal (`checking` in the engine's first 90 s, read again every 2 s, then every 30 s while refused) is the family's rule, which the engine calls. Its states are `approved`, `refused`, `checking` and `unknown` (a read that cannot tell). The engine's hello keeps its `local_network` words until every Local Network sentence comes from the family.
- **`approvals.list` is a view of `engine.state`** ([ADR-070](070-the-engine-keeps-one-read-model.md)): each row carries its id, state, holder (the app that carries the engine, or the bare binary), whether it is required, its sentence and its fix, the pane once macOS asks no more. `station approvals` prints it, one page under ADR-021's noun grammar.
- **Everything can be skipped** (the owner, 2026-11-26): no approval stops Spwn from running; a missing one is said by "Needs you" and by its row.
- **macOS will ask only after a press.** Today it does not: the engine probes Local Network at its start, so the prompt can appear unasked, and lots A2 and A7 change that: `approvals.ask` comes with the first-run Guide, and every prompt Spwn causes then follows a gesture of the owner's. The sentence macOS shows for Local Network is already the bundle's own `NSLocalNetworkUsageDescription`, "Spwn reaches the VMs it runs on this Mac and your Macs nearby." (the owner, 2026-11-26), and the row's sentence is that same constant, held equal by the architecture suite. The bare `station` binary has no bundle, so its prompt carries no sentence.

## Consequences

- The approvals the app holds (open at login, notifications) join the table once Spwn is one app with one identity; until then "once" cannot hold, since macOS charges three names.
- An engine started over ssh can never be approved; its row will say so (`cannot-ask-here`) and name the gesture that gives an approved engine.
- The Guide reopens by itself only when a required approval is lost, at most once per app version; every other loss is a "Needs you" finding and its row.
- [ADR-056](056-station-names-the-local-network-approval-a-mac-withholds.md)'s read is this family's probe; this record amends it, and the deferral of its first read to a press on a fresh Mac will amend it again.

## Amendment: the word is "permissions" (2026-11-29, Proposed)

The owner reversed the name on 2026-11-29: "permissions c'est mieux en termes". So the family is `permissions`, one row is a permission, its calls are `permissions.list` and `permissions.ask`, its command `station permissions`, its rule `permissions-owned`; "approval" joins the retired words `specs/architecture/` refuses, with no alias and no second command. Wherever the text above says "approvals" or "Approvals" for the family, the table, a call or the name the owner reads, read "permissions"; this record keeps its file name, its title and its text as they were written. The states keep their words (`approved`, `refused`), since "approve" stays what a Mac does for Spwn, and a file's mode stays the catalog key `permissions` of a package file, which no sentence the owner reads names.

## Amendment: the table holds every permission, and says who reads each (2026-11-29, Proposed)

The table gains five rows beside Local Network, and each row says who can read it and how macOS gives it.

| Permission        | Required | Read by                                  | Given                      |
| ----------------- | -------- | ---------------------------------------- | -------------------------- |
| Local Network     | yes      | the engine (its datagram)                | at Spwn's ask, then a pane |
| Open at login     | no       | Spwn's window, which tells the engine    | at Spwn's ask, then a pane |
| Notifications     | no       | the menu bar, which tells the engine     | at Spwn's ask, then a pane |
| Touch ID          | no       | the engine (LocalAuthentication, no ask) | at each use                |
| Automation        | no       | no one, before its first use             | at its first use           |
| Files and Folders | no       | no one, before a folder is shared        | at its first use           |

Three things follow.

- **A state the engine did not read is never `approved`.** A row the window or the menu bar holds reads `unknown`, with its reason, until that app tells the engine through `permissions.report`; the engine keeps what it was told in its memory alone, and takes no report of a row it reads itself or of one no app can read.
- **Two states join the four**: `not-asked`, which only a reporting app can say, and `cannot-ask-here`, where macOS can show no question. An engine started over ssh reads Local Network `cannot-ask-here` and sends no datagram, since macOS charges it to sshd and asks no one; its fix is a start from the Mac's own session.
- **`permissions.ask` is the owner's typed gesture** and asks for Local Network alone. Every other permission is asked by the app that holds it or by macOS at its use, and the engine refuses it with who asks instead.

Still open: whether Automation stays a row once the menu bar no longer drives Terminal, and the panes of the five new rows, which this record leaves unset until their URLs are read on a Mac.

## Amendment: a row is this Mac's, and only a read writes it (2026-11-29, Proposed)

Commit `e7e9509a1` said the engine "asks only at the owner's word" while its start still sent the Local Network datagram: that sentence was false, and an independent read refused the lot on it. Five rules replace it.

- **Nothing asks at the engine's start.** The engine sends no datagram when it begins. Local Network is read at the owner's `permissions.ask`, and when macOS has already refused the engine a dial to one of its own VMs, which is macOS's answer and no new question. Until one of them the row is `unknown`, said "not read yet", never `approved`. So an engine that starts again holds no Local Network read until it is asked: a healthy Mac's row reads "not read yet" after each restart.
- **A row is written on its own Mac.** `permissions.report`, `permissions.ask`, `engine.permission-tell` and `engine.permission-ask` are here-only: the call gate refuses one that another machine sent. `engine attach`, the far end of another Mac's link, marks every frame it reads as far whatever the frame says; the engine's socket and `guest serve` believe the frame's own field, being this Mac's own processes. An architecture rule fails a call of the family that writes or asks without the mark. Another Mac reads names and states through `permissions.list` alone. Not yet: a paired device makes no call, its door opening no channel, so the day it serves one its frames must arrive marked far by the door.
- **A state is only what a read returned.** The engine's write path for a told state takes the rows an app holds (`open-at-login`, `notifications`) in a state macOS answers, and nothing else: no caller tells `local-network` or `touch-id` approved.
- **A fake answers what is unsafe to assume.** The world's presence read says `unknown` until a story says its Mac can ask, and the contract opens an implementation over its evidence, so one that answers `approved` with none fails.
- **The hello carries the reads, and a mismatch refuses nothing yet.** The hello's `local_network` became `permissions` in the unreleased revision 2; a client built before it reads no Local Network state from a newer engine. Not yet: a mismatch on permissions does not refuse the link between two Macs, which is the channel lot's. The hello may still carry a told row, which any process of the owner's session can write through the engine's socket; it is kept because nothing decides on one: no told row is required, so none raises a finding, blocks a VM or gates a link.

Not held: the engine cannot tell the window from the menu bar on its socket, so "the reporter that owns the permission" is the table's rule on the row, not an identity it checks.
