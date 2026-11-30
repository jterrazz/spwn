# desktop

The one desktop app of the program: its window, the Guide of its first launch and its menu bar, with one entry per system.

The window, the Guide and the menu bar are parts of one app and one process, so they are one folder. Its layers carry the names of an application: `application` with its `gateway`, what it needs from outside, as in every brick of this tree; `infrastructure` split in `inbound`, what drives the app, and `outbound`, what it reaches, `composition`, and one entry per system at the root of `src/`. It has no `domain/`: a face holds no rule, and every rule is the core's.

| Part                                           | Status  | Is                                                                                              |
| ---------------------------------------------- | ------- | ----------------------------------------------------------------------------------------------- |
| `src/macos.ts`                                 | living  | the entry on macOS: the composition, handed the shell of macOS, and its window opened           |
| `src/linux.ts`                                 | outline | the entry on Linux: the same composition, handed a shell that does nothing yet                  |
| `src/composition/`                             | living  | what an entry is handed, and the generated list of the displays this build draws                |
| `src/application/gateway/`                     | living  | what the app needs from outside, as types: the system it runs on, and the engine                |
| `src/application/navigation/`                  | living  | where the desktop is: the space, the page, the bar's width, as values and pure functions        |
| `src/application/page/`                        | living  | the document of a page, as blocks, and the state a page is shown in                             |
| `src/infrastructure/inbound/window/`           | living  | the window: the frame, its switch and trees, the engine's line, and a machine page by page      |
| `src/infrastructure/outbound/shell/`           | living  | the shell of each system, behind the gateway                                                    |
| `src/infrastructure/outbound/engine/`          | living  | the engine of this tree, asked through its socket, behind the same gateway as the demo          |
| `src/infrastructure/outbound/replaced-engine/` | living  | the engine the Mac already runs, behind the gateway, until the engine of this tree answers      |
| `src/infrastructure/outbound/demo/`            | living  | the content of the approved reference, as typed documents, behind the same gateway              |
| the Guide                                      | living  | the first launch, one page per step, drawn over the window; its steps are the demo's            |
| `native/`                                      | living  | the process the system runs: a window, the menu bar, their links to the engine, nothing started |
| the menu bar                                   | living  | the status item of macOS and its panel, in Swift, under `native/macos/menubar/`                 |

## The build named Spwn Next

`native/` builds an application named Spwn Next, `com.jterrazz.spwn.next`, that sits beside Spwn and changes nothing of it: it starts no engine, installs and updates nothing, and its own code writes its log alone. On macOS it shows its own menu bar item, beside the one Spwn shows until the swap; closing its window hides it, and the process lives until Quit. `specs/bench/build-next.sh` builds it, on a Mac, as a build of development. `specs/bench/build-release.sh` builds the release beside it, under a name and an identifier of its own, Spwn Next Release and `com.jterrazz.spwn.next.release`, so the two are never taken for one another; it built on a throwaway macOS VM once (2026-11-29, 4.67 MiB, signed ad hoc and not notarised), and nothing installs what it builds.

It opens one dark window, the frame of the desktop:

- **The bar**, on the left: the switch of the three spaces as three fixed tabs over the dot ground of the space shown, the tree of that space, and a foot that says the engine in a few words beside Devices and Settings. Its edge drags it from 248 to 360, and under 200 it collapses to a rail of 56.
- **The trees**: in Machine, the Macs the engine lists and their machines, read from the engine the Mac already runs; the other entries of the three spaces are written in the adapter of that engine, which has no navigation to give. While the engine has not read its machines, or refused to, their group says so, with the refusal in the engine's words, and never that none is listed.
- **The top bar**: back and forward, and the path of the open page. The inbox drops what needs the owner, then what can wait, and a row opens the page that answers it. Find, by its button or ⌘K, lists the pages the three trees open, machines included, then those of the foot, by a name that holds what is typed, eight at most; Enter opens the first, as a press on a row does.
- **Over the window**: a page of the Guide is drawn across the window, over the page it was opened from, which stays drawn beneath it and out of reach of a press and of a reader of the screen. A call that asks to be confirmed opens a sheet the same way. A call that asks a name and is made on nothing named asks it in that sheet as the value of the input it names, and carries it as that argument: Add a secret asks its name, and Grant the machine a secret is granted to.
- **The page**: its head, what the engine says when it does not run, and its body, `Body` in `main.tsx`, which is replaced when the open page changes and outlives every line the engine says. When the engine does not run, the page says the engine's whole sentence: stopped, absent, one that answers and has given no verdict yet, or one the engine judges this build cannot read, with the revision of the state this build reads and which side to update.

The window is never narrower than 1080: the bar at its widest, 360, beside a page of 720, which leaves a line of 672 between its margins. It is never shorter than 700.

## What a launch draws

The desktop is drawn first, on the demo; plugging an engine comes last. `src/infrastructure/outbound/demo/` holds the content of the approved reference as typed documents, behind the gateway of the engine, and `src/composition/launch.ts` chooses what it draws from the build, never from the environment.

A build decides what it draws. A release, the process built without its `dev` feature over the page `pnpm run build` writes, draws the engine the Mac runs and reads no word of its launch; its entry, `src/macos.ts`, hands the desktop no demo, so its bundle holds none and no build that ships shows the demo's Macs as real ones. A build of development (`specs/bench/build-next.sh` makes one, over the page `pnpm run build:next` writes, whose entry is `specs/website/__setup__/next.ts`; the proof is always one) is handed the demo, draws it, says "Demo" at its foot, and reads these words:

| Word                  | Chooses                                                                               |
| --------------------- | ------------------------------------------------------------------------------------- |
| `--source engine`     | the engine of this tree, through its adapter, `outbound/engine/`                      |
| `--source replaced`   | the engine the Mac already runs, through the adapter of the replaced engine           |
| `--variant <name>`    | how the demo answers: `drawn`, `loading`, `empty`, `failed`, or `refusing` every call |
| `--page <id>`         | the page the window opens on, `<space>/<entry>`                                       |
| `--collapsed`         | the bar as its rail                                                                   |
| `--find <text>`       | Find, open at the start with the text typed                                           |
| `--width`, `--height` | the size of the window, read by the process                                           |

A variant is answered as an engine would answer it, and the window draws it: a page not read is loading, one that holds nothing is its document with no block, one not answered in time is unanswered with the document given last. The sentences and the buttons of those three states are the window's, in `page.tsx`; the demo writes none.

A button is a typed intent of its document. One kind opens a page, and navigates. The other is a call, by the name the command line gives it (`machines.create`), with its target and its arguments as data: the gateway's `act` answers it later, done or refused in a sentence, and the window draws the button busy meanwhile, then the outcome. A call that says what it `waits` for, a sheet or an engine call not built, is drawn closed to a press, saying it as its title. The demo acknowledges every call and does nothing, or refuses it in the variant `refusing`. Every call it draws is a command of the accepted command line: the Stop of a running workflow is `workflows.stop` and asks a yes, as `workflows stop` does, and Open System Settings is `permissions.ask`. The Library draws no Publish and no Reveal in Finder, which the reference does: the owner removed both (2026-11-29).

A span or a scope picked sends its id, and the page is read again under it: the demo answers another series per span, and the rows of one machine per scope.

The extensions of each tree are the ones the program lists, read from `src/composition/contributions.generated.ts`, with the names of the checks and the histories each declares. The demo names no extension: it answers a check by its findings and a history by the page that draws it, and reads of the page of each extension what it is handed for it, by the name the extension is handed under. The demo is a proof fixture: what stands in for each page is `specs/website/__setup__/stand-ins.ts`, the line it says in the card of every machine, whether it is off there, the line it says on a Mac, a row of its health whose Open is the extension's page, and, for a page the demo draws, the document of that page under what is asked of it, written in `specs/website/__setup__/pages/`; `pages.list` lists each with that line. The extensions it names stay outlines until their lots make them living, and a machine draws no card of an extension nothing stands in for.

The first page of a machine draws its extensions as cards, each with its switch, which calls `extensions.off` or `extensions.on` on that machine; its tree lists the ones that are on.

The demo writes the pages of the 28 states of the reference: the Overview of each space and its Library, file by file; each Mac and each machine with its Plugins and its Machinefile; the page of Machine that measures; Devices, Permissions, and the Guide step by step. Past them it draws the pages the owner accepted as drawn (2026-11-30), each state numbered after the 28: Accounts (28), Awake (29), Automations (30), a machine's extensions (31), Storage (32), Ports (33), Specs (34), Design (35) and Sandboxes (36). Each extension's page is drawn from what stands in for it, and so is the Specs of OS, which the program does not list; the Sandboxes of Agent, which it does not list either, the demo writes itself. Every other page says it is not built yet, under its own name.

## A page

A page is read through the gateway of the engine, by the name its entry opens, and only while it is open. The engine answers a document, `src/application/page/document.ts`: one sentence, said under the name of the page; the buttons, the span and the scope of its head, when it declares any; and a body of blocks of a closed list, the `Block` union of `block.ts`: a notice, tiles, briefs, cards, a whole in its shares, a table, facts, words, code, what a thing holds, a browser of files, the steps of a walk, a form of settings, each changed by a choice of options or by a switch, a list of items each in its tone, and a split of two columns of blocks. A card may carry a switch, which makes a call. A card shows its thing in a well, or a glimpse of the page it opens: colours, marks or the sketch of a page; cards of glimpses stand three to a line, and one that opens a page says so by a chevron at the end of its head. A cell of a table is one of a closed list too: words, a named thing, a badge, a series with its figure, a meter with its figure, a button. A tile is a summary in one glance: a title, one figure with its unit, one line and, when one is given, its series; briefs are one compact line of what carries no figure. Each block is drawn by its component of `ui/components`, in `body.tsx`; a kind with no component does not compile. Spwn draws the frame of a page alone; nothing but blocks is in its body.

A page is shown in one of seven states, decided in `src/application/page/state.ts` from the line of the engine and what it answered:

| State     | When                                            | The page says                                                              |
| --------- | ----------------------------------------------- | -------------------------------------------------------------------------- |
| `unbuilt` | the engine gives no document for it             | "<its name> is not built yet"                                              |
| `loading` | nothing was read yet                            | "reading", over the empty shapes of a body                                 |
| `unread`  | the engine refused it                           | "<its name> could not be read", and the engine's words, or its mark alone  |
| `empty`   | it was read and holds no block                  | "Nothing in <its name> yet"                                                |
| `drawn`   | it was read                                     | the sentence of its document, over its blocks                              |
| `kept`    | it was read, and the engine cannot be read now  | "Read on <the day, the minute and the zone>, and not since:", its sentence |
| `lost`    | the engine cannot be read, and nothing was read | "Nothing to show", and that it is drawn as soon as the engine can be read  |

Whether a document is kept is said with it, by the adapter that read it: the answer of the engine carries `kept` from the moment no engine answers, or one answers that the desktop cannot read, until one is read again. The answer carries `at` too, the instant the engine read it, as the engine wrote it. The window forms what a kept page says of it, `dated` in `page.tsx`: a time is said for who reads it, so it is the day and the minute in the zone of this Mac, with the zone's short name, written in English as every sentence of the window is, whatever the language of the Mac (day, month, year, a clock of 24 hours), and never an age, since the head is not drawn again as time passes. An engine that says it is stopped, or that it is not installed, still answers: its page is drawn as read.

A view the engine refused comes with a mark in the stream, and never with the cause. The page says that mark as a mark, "The engine marked its list of machines failed, and sent no cause.", and says "The engine said" only before words the engine did say.

Two rules hold every sentence of a page:

- **What was not read says "Not read", and why.** A number the engine did not give is never a zero, and a word is never left alone where a figure was due.
- **One fact is said once.** Over a document drawn as read, the window does not say the engine's line again: the sentence of the document is the engine's own.

Under `--source replaced`, the Overview is two views of the engine the Mac already runs, mapped in `overview.ts` and `fleet.ts` of its adapter:

- **Its sentence** is the verdict of the engine, with the Macs elsewhere counted in.
- **A notice** for each thing the engine marks as needing the owner, under the engine's severity. Its fix is a call this desktop does not make, and the notice says so. What can wait is a table at the foot.
- **Four tiles**: the machines running, CPU, memory and disk. The replaced engine gives no CPU figure in its summary and no history, so CPU says "Not read" and why on every engine there is, and no tile draws a series. A part of the disk with no bytes counted says "Not read" and that the engine gave no size.
- **Briefs**: every other line of the engine's summary, one compact line under the tiles.
- **Fleet**: each Mac and machine the engine lists, in the order and colour of the tree, with the engine's sentence under the engine's tone. A Mac the engine gives no tone for is said plainly.

On a stopped engine the verdict says so once, in the head, and its need "Engine stopped" is not said again as a notice. The tiles and the briefs are not drawn: one line stands in their place, "Not read: the figures of this Mac and the rest of its summary. They return when the engine starts.", and no machine is counted running. Fleet stays, since it is the engine's own answer, each row in the engine's sentence. The table of what can wait is drawn only when the engine lists something.

The desktop passes the words and the numbers of the engine as they are, a key printed as the engine wrote it when it gave no word. It forms six things, five in the adapter and one in the window:

| Formed                                       | From                                                         | Where                    |
| -------------------------------------------- | ------------------------------------------------------------ | ------------------------ |
| a size, in GB or MB                          | the engine's bytes                                           | `sized`, `overview.ts`   |
| the count of machines running, and of all    | the rows the engine lists, each marked running or not        | `running`, `overview.ts` |
| the figure and the unit of a measure         | cut out of the engine's words, "memory 12.4 of 16 GB"        | `measure`, `overview.ts` |
| the title of a tile, a brief and a section   | the engine's section key, its first letter raised or renamed | `titled`, `overview.ts`  |
| "This Mac", and a kind beside its image      | the engine's mark of the Mac it runs on; its two words       | `fleet.ts`               |
| the day, the minute and the zone of a moment | the instant the engine wrote, in English and this Mac's zone | `dated`, `page.tsx`      |

Which lines are tiles is a list in the adapter of the replaced engine, `FIGURES` in `overview.ts`, until the engine's lines carry a figure: the page draws whatever tiles and briefs its document holds, and `application/` knows none of them. The list cuts a measure out of the engine's prose, so it is work of that adapter and goes with it.

What it answers for the recording of two Macs is `src/infrastructure/outbound/replaced-engine/__tests__/machine-overview.two-macs.json`, held by a test of the adapter and kept beside it: it is the released engine's answer, which names that engine's own folders, so it is deleted with that adapter at the swap.

Under `--source replaced` a page is read and never written: a call a button of it would make is refused by the replaced engine's adapter, which says the call was not made. Reading it sends the engine nothing the frame did not already send: its two views come with the one stream `engine.state`, and the process lets through no other name than the two of `native.json`.

What the navigation answers for the recording of two Macs is `specs/navigation/navigation.read.json`, held by a test of the adapter: the document the engine of this tree will have to give, each entry by its label, its mark and whether it is nested. The adapter writes no group by hand: `tree.generated.ts` is that recording's groups, written by `make skeleton-generate`, and the engine fills only the group of the machines.

Under `--source engine` the adapter of the engine of this tree reads every page through `pages.read`, Activity included, with no mapper: the document is the engine's. A proof replays it with `?source=engine`, from `specs/pages/engine.json`, which `app/specs` writes from what the program answers on its wire (`go test ./app/specs -run TestTheRecordingTheDesktopReplays -record`) and holds to it; `?source=recording` draws that file as it is, with no socket and no adapter, and the stories of `window/engine.spec.ts` hold the two pages to be the same text.

The lists of the Agent and OS spaces are the engine's pages too, each read once for its whole space and never for a machine: Agents, Teams and Sandboxes under Workforce, Projects and Workflows under Work, as its tree lists them. The recording reads each in a project of two agents, and the stories hold each page from the engine to the one the recording holds, word for word. Workflows is an entry the engine lists and does not read yet, so its page says it is not built. No list carries a button: whether an agent runs, and the calls that start, stop or talk to one, are not the engine's yet.

The engine judges the desktop, never the reverse: the adapter's first call is `engine.judge`, with the extension API of `@spwn/extension`, the one this desktop speaks. While the engine has given no verdict, it is said not read yet; compatible, it runs, with no version, since its status names none; incompatible, the window says the engine's own sentence, which names the older side and what to update. A page not read yet that the engine breaks on, or answers in a shape this desktop does not know, is unread with why, never still being read; "The engine said:" stands only before the words of a refusal the engine sent.

What the desktop keeps between two launches (the bar, the space, the page, the last page of each space) is one text its own webview holds; nothing of it reaches the engine.

Still false:

- To say one line and list the Macs, the adapter follows every view of the engine. The verdict comes with the stream `engine.state`, which the replaced desktop opens on all its views at once, and the adapter holds that stream as it is.
- The values of the frame sit in `src/infrastructure/inbound/window/tokens.css`, and `ui/theme` is still an outline: its page says its values are generated, and nothing generates them yet.
- The frame is drawn with no component of `ui`: its own notice of the engine and its "not built yet" are styles of `window.css`, beside the blocks of `ui/components` a body is made of.
- No call does anything: the demo acknowledges it and is wired to nothing, and under `--source engine` every call is refused. One exception: the demo hands Allow for Notifications (`permissions.ask` on `Notifications`) to the shell, whose `allow` has the app ask macOS; the engine's adapter does not yet (S4-22b).
- The Apply of a Machinefile hands back the digest of the plan its page shows, as `seen`, in the demo alone, where the digest is written by hand (`PLANNED` in `outbound/demo/own.ts`). The adapter that shows the plan the engine answered and hands its digest back with the yes is S4-22a's.
- The steps of the Guide are written in the demo; nothing reads `core/engine/permissions`.
- The demo's tree lists the page each extension declares, under its icon and by its order, and an extension that declares none, Servers, is not listed. The tree of a build of the replaced engine, `outbound/replaced-engine/navigation.ts`, still writes its entries and their marks by hand, until the engine of this tree answers its navigation (S3-14a).
- Design is an extension of OS the program lists, so it is drawn under the group of the extensions of OS, where the reference draws it under Knowledge. Its page is the document its stand-in holds, and the page each of its cards opens says it is not built. Specs is an extension of OS the program lists too, so it is drawn under the same group, where the reference draws it under Knowledge, and its page is the document its stand-in holds. Of its specs, only `window/library.spec` is told, and no spec is run: no command of the command line runs one.
- The buttons of Sandboxes are the `sandboxes` commands of the command line, each PROPOSED and none built (`sandboxes.create`, `sandboxes.enter`, `sandboxes.logs`): every build, a release among them, draws each waiting for them, closed to a press.
- The Agent space says sandboxes, the owner's word, where the reference says the word he gave up: the record of state 04 holds the reference's, and the measure replaces it by his, as a decided difference.
- The 28 states of the reference are drawn, and each is measured but the page of a machine, whose accepted target state 31 measures instead; past them only the pages accepted as drawn: the pages of an extension other than Activity, Accounts, Awake, Automations, Storage, Ports and Design, and the entries of Agent and OS other than their Overview, their Library, Sandboxes and Specs, say they are not built yet. The sheets that pick what a call is made on are not built: Share a port, whose call takes its port, and Move a folder, whose call takes its folder, are drawn, and wait for them, closed to a press.
- The stand-in of Awake on a Mac still says This Mac sleeps normally, where its page says it is kept from sleeping: state 06 is recorded with that line.
- A switch of Awake is handed to the call that keeps a Mac as the argument `true`; how a switch is passed by the call of a button is decided by no command yet.
- The switches of a machine's extensions call `extensions.on` and `extensions.off`, the command line's `spwn extensions on|off <extension> --machine <machine>`, and take a press: the demo acknowledges each and turns nothing, and the link of Spwn Next to the replaced engine refuses it, as it refuses every call.
- Two rules are held by no border: that `application/` names no noun of a brick beyond the names of the extensions, and that a page body is blocks only, which the closed `Block` union holds in the compiler alone.
- Under `--source replaced` the Overview shows no gesture and no graph, and its words are the replaced engine's own: a tile says "set by Machines", a machine's kind is "linux".
- Find knows the pages by their names, and nothing inside them: no plugin, file or run is found, where its field says a plugin.
- No budget of size or speed is written or held for the build.
- The lights of the window are the system's; the page draws none, so a capture in a browser shows none.
- The watch of the engine's socket, `native/src/socket_watch.rs`, is proved on a Mac alone: its tests that watch a socket are `cfg(target_os = "macos")`, so the Linux benches run only the one that says a watch is refused off a Mac.

`pnpm run build:proof` builds the same desktop into `.artifacts/desktop/proof/`, at the root of the repository and out of the tree the rules read, for a browser that has no engine. `proof.html` draws the demo, and reads the words of a launch from its address: `?page=<id>`, `&variant=<name>`, `&collapsed`. `pnpm run test:stories` drives it as a user, in a real browser, and `make check` runs it as `make stories`. `specs/website/window/` holds the stories, written with `@jterrazz/test`: what is said, what can be pressed, what a press becomes.

`specs/website/measure/` holds the measure against the reference, which runs with the stories: every built state is drawn in Chromium and in WebKit, in the frame the reference was recorded in, and the place and the size of each of its parts are compared with the record, to a hundredth of a pixel. `pnpm run measure` runs it alone, and `pnpm run measure -t "state 11"` one state. `specs/website/__setup__/states.ts` lists the states, the parts measured, and the differences that were decided, each with its reason: a row that differs and is under none of them turns its state red. The records are `reference/<number>-<id>.<browser>.json`; to record them again, or a state added to the list, copy the page of the reference to `reference/page.html`, or the target a state was accepted from, its `target` in `states.ts`, to `reference/<target>.html`; neither is ever committed. Then run `pnpm run measure:record`: it records again the states of the pages copied, and only them. Neither runs under `pnpm run test`, since both need the two browsers installed; `pnpm run test` runs the module tests and the rendered ones (`*.test.tsx`), which are drawn in Chromium alone.

`specs/website/demo/` holds the demo to the kernel's check and to the plugging table. Every page a press reaches, from the navigation, the foot, the Guide and the states measured, then every page a document opens, is read as first asked and under each option of its pickers, and each one the demo draws is opened in a browser, where it says its sentence; the steps of the Guide, drawn over the window, are walked by the stories of `around` instead. The documents are `specs/pages/demo.json`, with `null` for a page the demo writes none for. `app/specs/documents_test.go` reads each into the kernel's types and judges it by its check, so a page the demo draws and no part of the program could write is red in `make test`. The six pages the demo draws as the reference draws them, and the kernel refuses, are listed there with their refusal and why. To write the file again, delete it, run `pnpm run test:stories specs/website/demo/`, then `make fix`.

## The plugging table

`specs/pages/plugging.json` is what plugging an engine into the desktop means, and `specs/architecture/skeleton/plugging_test.go` holds it to the program:

- **The gateway.** Each method of `Engine` names the document it answers and the call of the program that answers it: `follow` is `engine.status`, `navigate` is `navigation.read`, `list` is `pages.list` and `read` is `pages.read`. `act` makes the call its button names. The spec of the demo holds the rows to the methods of the type, and the test holds each call to one a handler answers.
- **The pages.** Each page the demo writes a document for is matched by exactly one row, a pattern of its name. The row names the call that will answer its read, answered or owed, or says the gap no call fills: Specs and Design are outlines whose calls are not designed.
- **The calls.** Each call a button of the demo makes is one the program answers, one a part owes, or one the accepted command line names. Otherwise it is listed in the table with why.

`proof.html?source=<name>` draws a recording of the replaced engine instead, with `&unlisted` for an engine that has not read its machines, `&unsummed` for one that has not read what it says of this Mac and `&dropped` for one that stops answering after a second and a half. The build of the application never holds it.

## The Linux entry, said plainly

Nothing ships a Linux desktop of Spwn. `src/linux.ts` exists so that the app has one entry per system and one composition: it composes the same window with a Linux shell, and no build is declared for it. What it would be is a desktop on a Linux computer that runs no virtual machine itself and drives the Macs it is paired with.

## Owns

- `src/macos.ts` and `src/linux.ts`: one entry per system, each the composition handed its shell; the entry of macOS opens the window of `src/composition/macos.ts` in the page that loads it, and hands it no demo.
- `src/composition/compose.ts`: what an entry is handed, and the one place that names the adapter of the replaced engine; `src/composition/displays.generated.ts`: every display this build draws, written from the list of the program.
- `src/composition/launch.ts`: the profile of a build and the words of a launch, the engine they choose and where the window opens; `src/composition/contributions.generated.ts`: every extension of the program with the space it adds to, written from the list of the program.
- `src/infrastructure/inbound/window/formed.ts`: what the window forms from the values of a document: the words of a number, an age, a length of time, the shares of a series, the colour of a measure.
- `specs/website/__setup__/proof.ts` and `proof.html`: the desktop of a proof, over the demo or a recorded one; `next.ts`: the entry of a build of development; `demoed.ts`: the demo they hand in; `stand-ins.ts`: what stands in for the page of each extension, and of Specs.
- `src/infrastructure/outbound/demo/`: the demo: `demo.ts`, its pages by id; `variant.ts`, its variants; `stand-in.ts`, the shape of what it is handed for a page; `navigation.ts`, its trees; `machine.ts` and `spaces.ts`, the Overviews, Sandboxes and the page that measures; `houses.ts`, `machines.ts` and `own.ts`, a Mac or a machine and the pages under it; `shelves.ts`, `library.ts` and `filed.ts`, the Library and a file of it; `around.ts`, Devices, Permissions and the Guide; `cells.ts`, what they are written with.
- `src/infrastructure/inbound/window/cells.tsx`: a cell of a table, the buttons, the span and the scope of a head, each drawn by its component and handed what a press does.
- `specs/website/`: the stories of the window and the measure of its states against the reference, driven in a browser over the proof.
- `src/application/gateway/shell.ts`: the system the app runs on, as the app needs it, and what the app keeps of its own; `src/application/gateway/engine.ts`: the engine's line, a closed list of states that carries facts and no sentence, its navigation, the tree of each space, and the reading of a page.
- `src/application/navigation/state.ts`: where the desktop is, and every move of it: a page opened, a space switched to, back and forward, the edge dragged, the bar collapsed, what is kept and restored.
- `src/application/page/document.ts`: the document of a page and what the engine answers for a page; `block.ts`: its blocks; `value.ts`: what a block is written with; `state.ts`: the state a page is shown in.
- `src/infrastructure/inbound/window/frame.tsx`: the parts of the bar, the switch, the tree and the foot, React components drawn from values; `main.tsx`: the top bar, and the page with the body a page mounts in; `page.tsx`: a page that was read, and the sentence of each state; `body.tsx` and `drawn.tsx`: its blocks, each drawn by its component; `over.tsx`: what is drawn over the window, the Guide and the inbox; `sheet.tsx`: the sheet of a call that asks to be confirmed, or asks a name; `desk.ts`: what the frame is drawn from, the line and the navigation of the engine, where the desktop is and the open page as read, with no React; `moves.ts`: where a key takes it; `desktop.tsx`: the frame whole, its edge, and the frame opened in a page; `icons.tsx`: the icons; `tokens.css`: every colour, size and curve of the frame; `fonts/`: Geist and Geist Mono, with their licence.
- `src/infrastructure/inbound/window/window.ts`: the asking, and the frame a display is drawn in; `engine-line.ts`: the sentence of each state of the engine.
- `src/infrastructure/outbound/shell/`: one adapter of the shell per system.
- `src/infrastructure/outbound/engine/`: the adapter of the engine of this tree, the third beside the demo and the replaced engine: `engine.ts` fills the gateway with the calls `engine.judge` and `engine.status`, which say its line, `navigation.read`, `pages.list` and `pages.read`, each watched by `watched.ts`, asked again 2 s after each answer, and opened again 1 s after the engine broke on it, 2 s on a break that follows a break with no answer between them; a page read before is said kept meanwhile. Its document is the engine's, with no mapper: a page of every machine is the engine's, one row per machine. `tauri.ts` asks through the process, whose `native/src/next.rs` holds one connection per call to `~/.local/state/spwn-next/engine.sock` and lets through those five reads alone. Under it a call a document declares is refused, not made.
- `src/infrastructure/outbound/replaced-engine/`: the adapter that fills the gateway of the engine; `pages.ts` there says which page it gives a document for and from which views, and `overview.ts` maps them; `native.json` there holds the calls the process lets through and where the socket is. The rest of what the process knows of that engine is in `native/src/`: four frames in all, each in the envelope `v: 2`, which are the hello it says itself, `engine.hello`, the call `engine.read`, the stream `engine.state`, and the frame that cancels a request; and the longest line each side reads.
- `native/`: the process, in Rust, and what packs it as an application.
- `index.html` and `vite.config.ts`: the page the process loads, and its build into `dist/`, or into `.artifacts/desktop/proof/` for a proof.
- `specs/bench/build-next.sh`: the build of development of the application, run on a Mac; `build-release.sh`: its release, under a name of its own.

## Who imports what

- `src/application/`: its own files and the API. Neither the shell nor what draws: it is the route, the state of a page, the order of the Guide and the gateways.
- `src/infrastructure/inbound/`: what draws, `react`, since the strict surfaces are drawn here with `ui`; and the API of the shell, for what the system tells the app.
- `src/infrastructure/outbound/`: the API of the shell, and nothing that draws.
- `src/composition/` and the two entries: everything of the app.
- A test file: the libraries of a test, as in every zone.

The engine the Mac of the owner runs is not in this tree. Until the engine of this tree answers, the app reaches it through one folder of `src/infrastructure/outbound/`, named for the replaced engine, a line of the table `Bridges` of the rules: it fills a gateway, exports no type of the wire, and the composition alone names it. Nothing else here imports what is replaced.

## Never

- The name of a display written by hand: a page carries it, as an open string.
- A rule, or a request a display makes itself: a display is given its document.
- A `domain/` folder: a face holds no rule.
- A value of its own environment: the engine gives it the configuration.
- A second face for a part of it: the window, the Guide and the menu bar are parts, said here.
