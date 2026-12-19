# navigation

The tree of each space and of each machine, and the read of one page, built from what every part gave.

A face draws a tree and opens a page; it never knows which part of the program gave either. This brick is handed every page the parts gave and the names of the machines that are there. It answers the tree, names each page once, and reads a page of blocks by that name: the call of its part is asked, and its presenter folds the answer into a document.

```sh
.artifacts/go/spwn navigation read --json
.artifacts/go/spwn pages list
.artifacts/go/spwn pages read machine/dev/example --json
```

## Read it in five minutes

1. `contract/navigation.go`: three calls, `navigation.read`, `pages.list` and `pages.read`, and the three ways they fail.
2. `internal/domain/name.go`: the one place a page is named, `machine/<machine>/<id>`, and taken apart.
3. `internal/application/navigation.go`: the tree, a place per machine; the list; the read of a page, which always answers a state.
4. `composition.go`: what the engine hands it, and the three calls.

## Who reads it

- **The desktop app**: its gateway to the engine is these calls. `navigate` is `navigation.read`, and `read` is `pages.read` under the name an entry opens; what they answer is `Navigation` and `PageRead` of `@spwn/extension`, key for key.
- **Find**: `pages.list` is every page that can be opened, before anything is asked of a machine.

## Owns

- The tree of the three spaces the desktop switches between: the Agent and OS trees are empty in beta 1.0, and the desktop draws a "coming" page for each that asks nothing here (DECISIONS "beta 1.0 is the Machine domain alone"). The Machine tree holds the machines that are there, the groups its lists are listed under and its group Extensions, and for each machine a place whose group is the pages every part gave, the ones of the core first; each entry of a page is marked by the icon its page says, and the pages are listed by their order.
- The read of a page of the space: a list a brick of the core gives, read once for the whole space and never for a machine, named `machine/<id>`; a list its brick does not answer yet is an entry of its group, read `absent`. A page a part gives of the Agent or OS space is in no tree and no list, and its name reads `absent`.
- The count beside a machine that needs its owner, the inbox that lists it, and the sum of what waits: the count is `findings`', handed by the engine as a number per machine.
- The name of a page, written and taken apart in one file.
- The read of one page of blocks: `read` with its document, `unread` with the code and the sentence of the part that refused, `absent` for a name this build did not write and for a page whose body is code.
- The remedy of machines that could not be listed: a page read `unread` for that, and the tree's group that says it, carry the button the judge it is handed answers for the error the listing refused with, judged sound as any button, and none when it knows none; a part's own refusal never carries one. It names no brick: the judge is the composition root's (QA-FIX-8 ruling, plan amendment 163).
- The page of a machine's place, `machine/<machine>`, the one its entry opens: listed before the pages under it and read through what the space handed, for a machine that is there alone; a page of every machine of the same name is read first, and a build whose space hands none reads it `absent`.
- The refusal of a document that is not sound, or that its pattern does not hold: it never reaches a face.

## Never

- The name of a part: it is handed pages, and reads each through what the engine bound.
- A document of its own: a presenter writes it, in the part that gave the page.
- A failure of the tree on what could not be read: machines that could not be listed are a group that says why, after the machines the engine hands as there whatever the others answer (This Mac, on a Mac), which keep their entries, places and pages; and a check that could not be read is counted as a need.
- A route, a colour or an icon file: an entry says the name of a page and the name of a mark.

## What is a seed here

- A machine is marked by its kind alone, never by an icon it declares: a machine always there, This Mac, says the icon `mac`, flat, and every other is a machine a Mac runs, the dot of the next data colour, nested (`machineMarked`, D23). A paired Mac is no machine always there, so it is dotted as a machine a Mac runs.
- The Machine tree holds one group of its own, Extensions: the pages read over every machine and the pages of outlines, which nothing reads yet, so their names read `absent`. Its other groups are the ones its lists name; its opening group, its Overview and its Library, is given by nothing yet.
- A page is read once: `pages.read` does not answer again when what it holds changes, and it takes none of `tabs`, `sought` and `unfolded` yet, which are declared as owed.
- The tree waits on the checks of every machine, since `findings` keeps nothing between two readings, and it is said once: `navigation.read` does not answer again when a machine comes or goes.
- The tree says no badge on a machine, nothing that `waits` in the inbox, and `0` for Settings: nothing gives a state of a machine, a wait on someone else or a count of Settings yet.
- A read never answers `unanswered` or `loading`: nothing here waits on a machine with a deadline.
