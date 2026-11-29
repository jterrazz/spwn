# desktop

The one desktop app of the program: its window, the Guide of its first launch and its menu bar, with one entry per system.

The window, the Guide and the menu bar are parts of one app and one process, so they are one folder. Its layers carry the names of an application: `application` with its `gateway`, what it needs from outside, as in every brick of this tree; `infrastructure` split in `inbound`, what drives the app, and `outbound`, what it reaches, `composition`, and one entry per system at the root of `src/`. It has no `domain/`: a face holds no rule, and every rule is the core's.

| Part                                           | Status  | Is                                                                                         |
| ---------------------------------------------- | ------- | ------------------------------------------------------------------------------------------ |
| `src/macos.ts`                                 | living  | the entry on macOS: the composition, handed the shell of macOS, and its window opened      |
| `src/linux.ts`                                 | outline | the entry on Linux: the same composition, handed a shell that does nothing yet             |
| `src/composition/`                             | living  | what an entry is handed, and the generated list of the displays this build draws           |
| `src/application/gateway/`                     | living  | what the app needs from outside, as types: the system it runs on, and the engine           |
| `src/infrastructure/inbound/window/`           | living  | the window: the line of the engine, and a machine drawn tab by tab with its displays       |
| `src/infrastructure/outbound/shell/`           | living  | the shell of each system, behind the gateway                                               |
| `src/infrastructure/outbound/replaced-engine/` | living  | the engine the Mac already runs, behind the gateway, until the engine of this tree answers |
| the Guide                                      | outline | the first launch: one step per permission, read from `core/engine/permissions` alone       |
| `native/`                                      | living  | the process the system runs: a window and a link to the engine, and nothing started        |
| the menu bar                                   | outline | the status item of macOS and its panel, under `native/`                                    |

## The build named Spwn Next

`native/` builds an application named Spwn Next, `com.jterrazz.spwn.next`, that sits beside Spwn and changes nothing of it: it starts no engine, installs and updates nothing, shows no menu bar, and its own code writes its log alone. It opens one dark window that says the line of the engine the Mac already runs: running with its version, stopped, absent, one that answers and has given no verdict yet, or one the engine judges this build cannot read, with the revision of the state this build reads and which side to update. `specs/bench/build-next.sh` builds it, on a Mac.

Still false: to say that one line, the adapter follows every view of the engine. The verdict comes with the stream `engine.state`, which the replaced desktop opens on all its views at once, and the adapter holds that stream as it is.

## The Linux entry, said plainly

Nothing ships a Linux desktop of Spwn. `src/linux.ts` exists so that the app has one entry per system and one composition: it composes the same window with a Linux shell, and no build is declared for it. What it would be is a desktop on a Linux computer that runs no virtual machine itself and drives the Macs it is paired with.

## Owns

- `src/macos.ts` and `src/linux.ts`: one entry per system, each the composition handed its shell; the entry of macOS opens the window in the page that loads it.
- `src/composition/compose.ts`: what an entry is handed, and the one place that names the adapter of the replaced engine; `src/composition/displays.generated.ts`: every display this build draws, written from the list of the program.
- `src/application/gateway/shell.ts`: the system the app runs on, as the app needs it; `src/application/gateway/engine.ts`: the engine's line, a closed list of states that carries facts and no sentence.
- `src/infrastructure/inbound/window/window.ts`: the asking, and the frame a display is drawn in; `engine-line.ts`: the sentence of each state of the engine, and the one line the window writes.
- `src/infrastructure/outbound/shell/`: one adapter of the shell per system.
- `src/infrastructure/outbound/replaced-engine/`: the adapter that fills the gateway of the engine; `native.json` there holds the calls the process lets through and where the socket is. The rest of what the process knows of that engine is in `native/src/`: four frames in all, each in the envelope `v: 2`, which are the hello it says itself, `engine.hello`, the call `engine.read`, the stream `engine.state`, and the frame that cancels a request; and the longest line each side reads.
- `native/`: the process, in Rust, and what packs it as an application.
- `index.html` and `vite.config.ts`: the page the process loads, and its build into `dist/`.
- `specs/bench/build-next.sh`: the build of the application, run on a Mac.

## Who imports what

- `src/application/`: its own files and the API. Neither the shell nor what draws: it is the route, the state of a page, the order of the Guide and the gateways.
- `src/infrastructure/inbound/`: what draws, `react`, since the strict surfaces are drawn here with `ui`; and the API of the shell, for what the system tells the app.
- `src/infrastructure/outbound/`: the API of the shell, and nothing that draws.
- `src/composition/` and the two entries: everything of the app.
- A test file: the libraries of a test, as in every zone.

The engine the Mac of the owner runs is not in this tree. Until the engine of this tree answers, the app reaches it through one folder of `src/infrastructure/outbound/`, named for the replaced engine, a line of the table `Bridges` of the rules: it fills a gateway, exports no type of the wire, and the composition alone names it. Nothing else here imports what is replaced.

## Never

- The name of a display written by hand: a tab carries it, as an open string.
- A rule, or a request a display makes itself: a display is given its document.
- A `domain/` folder: a face holds no rule.
- A value of its own environment: the engine gives it the configuration.
- A second face for a part of it: the window, the Guide and the menu bar are parts, said here.
