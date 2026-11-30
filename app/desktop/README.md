# desktop

The one desktop app of the program: its window, the Guide of its first launch and its menu bar, with one entry per system.

The window, the Guide and the menu bar are parts of one app and one process, so they are one folder. Its layers carry the names of an application: `application` with its `gateway`, what it needs from outside, as in every brick of this tree; `infrastructure` split in `inbound`, what drives the app, and `outbound`, what it reaches, `composition`, and one entry per system at the root of `src/`. It has no `domain/`: a face holds no rule, and every rule is the core's.

| Part                                 | Status  | Is                                                                                   |
| ------------------------------------ | ------- | ------------------------------------------------------------------------------------ |
| `src/macos.ts`                       | living  | the entry on macOS: the composition, handed the shell of macOS                       |
| `src/linux.ts`                       | outline | the entry on Linux: the same composition, handed a shell that does nothing yet       |
| `src/composition/`                   | living  | what an entry is handed, and the generated list of the displays this build draws     |
| `src/application/gateway/`           | living  | what the app needs of the system it runs on, as a type                               |
| `src/infrastructure/inbound/window/` | living  | the window: it asks a machine for its pages and draws each with the display it names |
| `src/infrastructure/outbound/shell/` | living  | the shell of each system, behind the gateway                                         |
| the Guide                            | outline | the first launch: one step per permission, read from `core/engine/permissions` alone |
| `native/`                            | outline | the process the system runs, and the menu bar of macOS                               |

## The Linux entry, said plainly

Nothing ships a Linux desktop of Spwn. `src/linux.ts` exists so that the app has one entry per system and one composition: it composes the same window with a Linux shell, and no build is declared for it. What it would be is a desktop on a Linux computer that runs no virtual machine itself and drives the Macs it is paired with.

## Owns

- `src/macos.ts` and `src/linux.ts`: one entry per system, each a single line of composition.
- `src/composition/compose.ts`: what an entry is handed; `src/composition/displays.generated.ts`: every display this build draws, written from the list of the program.
- `src/application/gateway/shell.ts`: the system the app runs on, as the app needs it.
- `src/infrastructure/inbound/window/window.ts`: the asking, and the frame a display is drawn in.
- `src/infrastructure/outbound/shell/`: one adapter of the shell per system.
- `native/`: an outline, its README alone.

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
