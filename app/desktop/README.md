# desktop

The one desktop app of the program: its window, the Guide of its first launch and its menu bar, with one entry per system.

The window, the Guide and the menu bar are parts of one app and one process, so they are one folder. Its layers carry the names of an application: `application` with its `gateway`, what it needs from outside, as in every brick of this tree; `infrastructure` split in `inbound`, what drives the app, and `outbound`, what it reaches, `composition`, and one entry per system at the root of `src/`. It has no `domain/`: a face holds no rule, and every rule is the core's.

| Part                                   | Status  | Is                                                                                                   |
| -------------------------------------- | ------- | ---------------------------------------------------------------------------------------------------- |
| `src/macos.ts`                         | living  | the entry on macOS: the composition, handed the shell of macOS and no fixture, and its window opened |
| `src/linux.ts`                         | outline | the entry on Linux: the same composition, handed a shell that does nothing yet                       |
| `src/composition/`                     | living  | what an entry is handed: the fleet a launch reads, the window, the Guide over it, what the app keeps |
| `src/application/fleet/`               | living  | the typed reads of the fleet, their pure rules, the acts and the command line each one ends with     |
| `src/application/routes/`              | living  | where the window is: an address, `#/…`, read and written as a route                                  |
| `src/application/gateway/`             | living  | what the app needs from outside, as types: the system it runs on, the engine, the work it begins     |
| `src/infrastructure/inbound/window/`   | living  | the window: its shell, its pages and tabs, the parts they draw and the overlays raised over it       |
| `src/infrastructure/outbound/engine/`  | living  | the engine of this tree, asked through the process; `fleet/` maps its contracts to the fleet's reads |
| `src/infrastructure/outbound/fixture/` | living  | the fleet in memory, the demo's world on a fixed hour: proofs and builds of development only         |
| `src/infrastructure/outbound/around/`  | living  | the steps of the Guide, the desktop's own, drawn from what the shell and the engine read             |
| `src/infrastructure/outbound/shell/`   | living  | the shell of each system, behind the gateway                                                         |
| the Guide                              | living  | the first launch: one sheet over the window, four steps, drawn until it is walked to its end         |
| `native/`                              | living  | the process the system runs: a window, the menu bar, their links, its own engine as a child          |
| the menu bar                           | living  | the status item of macOS and its panel, in Swift, under `native/macos/menubar/`                      |

## The build named Spwn Next

`native/` builds an application as one channel (`core/kernel/configuration/channels.ts`): Spwn, `sh.spwn.app`, the release, or Spwn Next, `sh.spwn.next`, the channel the work goes on in; each sits beside the other and changes nothing of it. It starts one program, the engine of this tree its bundle carries, as its child (`native/README.md`). On macOS each channel's app shows its own menu bar item; closing its window hides it, and the process lives until Quit. `specs/bench/build-next.sh` and `specs/bench/build-release.sh` build each channel's app through `build-app.sh`, on a Mac, as a release build of the window, and `make mac-bundle` reads each. `specs/bench/build-dev.sh` builds the build of development beside them, the channel next with the `dev` feature, which a release never carries (`native/build.rs`), under a name of its own, Spwn Next Dev, `sh.spwn.next.dev`.

## What a launch draws

The installed window takes its channel from the same build argument as the engine and CLI. Vite bakes it into the page. Every command the window displays or copies uses `program` from the display API, including each command in a chain. A run from source uses Next. The proof page draws the release references. Only demo mode substitutes the development entry.

A build decides what it reads. A release, the process built without its `dev` feature over the page `pnpm run build --mode "$SPWN_CHANNEL"` writes, reads the fleet from the engine of this tree, through the process (`engineFleet`, `outbound/engine/fleet/`), and reads no word of its launch; its entry, `src/macos.ts`, hands the desktop no fixture, so its bundle holds none: `src/composition/__tests__/macos.test.ts` follows what the entry of a release loads and holds that no module of the fixture is among it, and `make mac-bundle` reads the built app for a sentence the fixture alone holds. A build of development (`specs/bench/build-dev.sh`, over the page `pnpm run build:next` writes, whose entry is `specs/website/__setup__/next.ts`) is handed the fixture, draws it, and reads these words:

| Word               | Asks for                                                                      |
| ------------------ | ----------------------------------------------------------------------------- |
| `--source engine`  | the engine of this tree, as a release reads it                                |
| `--variant <name>` | how the fixture answers: `drawn`, `calm`, or `unserved`, shaped as the engine |
| `--page <route>`   | the route the window opens on, as its address writes it (`machines`)          |

The window opens on the page a launch asks for, else on the route the shell kept, else on the Command post, and keeps each route it moves to (`src/composition/launch.ts`). The Guide is drawn over it at every launch until it is walked to its end: its mark, `{"guide":"walked"}`, is kept beside the route and never in its place, so a Guide left midway comes back. The Guide's steps are the desktop's own (`outbound/around/`), framed over the engine of this tree: they read the device the shell measured, the hypervisor, the permissions macOS says, and the tree the engine reads, from which the step that sets this account up for machines is learnt; each act of a step is the call that step makes, the account's setup only with the owner's yes. The permissions are read at launch and at each return to the front, and each read is told the engine (`permissions.tell`), whatever the window draws.

What the window draws is the design of demo v9 final, measured part by part against the demo's recorded references (`specs/website/window/`). On the engine source every field no engine call serves is drawn unmeasured, never from the fixture, and every act no call carries is drawn closed (`application/fleet/commands.ts`, `ENGINE_ACTS`).

## What the process lets through

The window asks the engine only through `native/src/next.rs`, which lets through exactly the calls some code of the window asks: the reads of `ASKED`, the gestures of a machine (`LIFE`), the desktop's own acts (`OWN`: an image fetched again, this Mac named, this account set up), the operations' list, watch and cancel, the tell of the permissions, the explicit acts of `FLEET_ACTS`, and of the acts the program's pages declare (`acts.generated.rs`) only the three the window forms (`WINDOW_ACTS`). `native/src/next_test.rs` holds the whole list; `src/application/fleet/__tests__/commands.test.ts` holds that the process lets through no act beside the ones the window forms. The menu bar asks through its own list (`native/src/menubar.rs`).

## An engine that did not start, and a quit that waits

Two things the window says come from the shell, never from the engine, since they are said while no engine answers or while one is about to end.

- **Why the engine did not start.** `src/composition/refused.ts` puts the reason around the engine's line: why the process started none, or the refusal of the engine's start in its own words, read again every 2 s while nobody answers. The sidebar says it under the ghost (`inbound/window/shell/refused.tsx`), and offers a fresh memory only where the process read that one repairs the refusal: a press asks first, and only the yes reaches the shell.
- **A quit while an operation runs.** The overlays hear it from the shell and ask, naming what runs (`inbound/window/overlays/quitting.tsx`): Wait keeps the quit asked until the last operation the window holds ends, Cancel and quit quits now, and leaving the question quits nothing.

Neither is a state of the demo, so neither is measured against it: both are drawn in the old window's words, and held by unit tests.

## The fleet and its limits

- Health reads the observations from `checks.list`. Check now and Try now send no approval to the engine. A linked Mac is an outbound SSH route. A paired device holds admission to this Mac.
- The Rules switches and their default hour are local. Journal entries include the actor, rule and elapsed time when the engine recorded them.
- Rules displays the engine’s deletion caveat alongside its switch and repeats it above the command when enabling the rule. The sheet focuses Cancel. Only Turn on sends the matching yes.
- Extensions lists public plugin settings separately from the extension policies. Pending work can be retried. A change to a removal plan asks for approval again with its new digest.
- Machinefile picks skip whole keys once. The plan and the approved apply share the same ordered selection and digest. A removal also requires the machine name.
- Unmeasured fields include historical usage on disk, extension policies, Library sectors and tags, leftover disks and machine start and stop steps. Space freed by device remains closed.
- Open terminal is not built in the window: its press says so.
- Settings' "Show in the menu bar" is drawn unmeasured until a lot stores the app's preferences.

## The Linux entry, said plainly

Nothing ships a Linux desktop of Spwn. `src/linux.ts` exists so that the app has one entry per system and one composition: it composes the same window with a Linux shell, in the name of the app its caller hands it, and no build is declared for it.

## Owns

- `src/macos.ts` and `src/linux.ts`: one entry per system, each the composition handed its shell; the entry of macOS hands it no fixture.
- `src/composition/compose.ts`: the one composition: the fleet a launch reads, the window found by its folders, the Guide over it; `launch.ts`: the profile of a build, the words of a launch, what the app keeps and where the window opens; `guide.ts` and `confirmed.ts`: the Guide over the desktop's own steps; `answered.ts`: the reads of Notifications again after their Allow; `questions.generated.ts`: the question each call that asks says, written from the list of the program.
- `src/infrastructure/inbound/window/`: the window (its own README).
- `src/infrastructure/outbound/around/`: the steps of the Guide, `guide.ts`, `granted.ts`, `login.ts`, `checked.ts` and `marked.ts`, and `framed.ts`, the engine of this tree with those steps drawn by the desktop.
- `specs/website/`: the stories of the window and the measure of its states against the demo's references, driven in a browser over the proof build; `__setup__/proof.ts` and `proof.html`: the page of the proof; `next.ts`: the entry of a build of development.
- `index.html` and `vite.config.ts`: the page the process loads, and its build into `dist/`, or into `.artifacts/desktop/proof/` for a proof.
- `native/`: the process, in Rust, and what packs it as an application.
- `specs/bench/`: the builds of each channel's app, run on a Mac.

## Who imports what

- `src/application/`: its own files and the API. Neither the shell nor what draws.
- `src/infrastructure/inbound/`: what draws, `react` and `@spwn/components`, reading the fleet through its gateway alone.
- `src/infrastructure/outbound/`: the API of the shell, and nothing that draws.
- `src/composition/` and the two entries: everything of the app.
- A test file: the libraries of a test, as in every zone.

## Never

- Fixture data in a release, or a field the engine does not serve drawn from the fixture.
- An act that leaves without the confirmation it asks (ADR-023), or a command line formed by hand.
- A page listed by hand: a page or a tab registers itself by its folder.
- A `domain/` folder: a face holds no rule.
- A value of its own environment: the engine gives it the configuration.
- A second face for a part of it: the window, the Guide and the menu bar are parts, said here.
