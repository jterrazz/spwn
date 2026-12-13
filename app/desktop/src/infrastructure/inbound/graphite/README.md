# graphite

The new window of the desktop, drawn in Graphite v3 from the typed fleet reads, beside the old window until the swap.

It implements the design of demo v9 final (UI-SPEC.md of the programme's `demo-v6`): the demo's class structure, styled by the demo's own CSS split by owner, so the measure compares the same selectors. Nothing composes it into `src/macos.ts` before the swap; the proof entry `specs/website/__setup__/graphite.ts` draws it on the fixture.

| Part       | Is                                                                                                       |
| ---------- | -------------------------------------------------------------------------------------------------------- |
| `shell/`   | the frame: title bar, space switch, top bar, sidebar, engine line, the drawer under 720 px, live region |
| `parts/`   | the product parts every page draws: the ghost, a need row, an operation line, a state word              |
| `pages/`   | one folder per page, each a `page.tsx` that exports a `PageModule` as `module`                           |
| `tabs/`    | one folder per tab of a machine, each a `tab.tsx` that exports a `TabModule` as `module`                 |

## The shell

- **Where the window is** is an address, `#/…`, read and written by `src/application/routes/`: a navigation pushes it and focuses the page's h1, a filter replaces it, Back and Forward are the browser's own. An address of an earlier build lands on its page and is replaced; a tab a machine lacks opens Overview.
- **A page or a tab registers itself.** The composition globs `pages/*/page.tsx` and `tabs/*/tab.tsx` and hands the modules to the shell (`shell/modules.ts`), so a page adds its folder and touches no list. A route no page draws yet says "Not built yet" in place of a page. A page reads the route and opens another through `useNavigation()`, and says a finished act through `useAnnounce()`.
- **What the frame draws is a `ShellView`** (`shell/view.ts`): the devices with their machines, the needs of now, the engine's pose and line, the operations running, and the names the breadcrumb needs. The composition forms it from the fleet gateway, never from the fixture directly.

## Never

- Data read past the fleet gateway, or demo data on the engine source.
- A page listed by hand in the shell.
