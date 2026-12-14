# window

The window of the desktop, drawn with the design system of `@spwn/components` from the typed fleet reads.

It implements the design of demo v9 final (UI-SPEC.md of the programme's `demo-v6`): the demo's class structure, styled by the demo's own CSS split by owner, so the measure compares the same selectors. `src/composition/compose.ts` draws it, on the engine in a release and on the fixture in a build of development; the proof entry `../../../../specs/website/__setup__/proof.ts` draws it on the fixture.

| Part        | Is                                                                                                                                       |
| ----------- | ---------------------------------------------------------------------------------------------------------------------------------------- |
| `shell/`    | the frame: title bar, space switch, top bar, sidebar, engine line, the drawer under 720 px, live region                                  |
| `parts/`    | the product parts every page draws: the ghost, a need row, an operation line, a state word                                               |
| `pages/`    | one folder per page, each a `page.tsx` that exports a `PageModule` as `module`                                                           |
| `tabs/`     | one folder per tab of a machine, each a `tab.tsx` that exports a `TabModule` as `module`                                                 |
| `overlays/` | what is raised over the window: the confirmations, the menus, the palette, the sheets and the toasts; it holds the window and is its Ask |

## The shell

- **Where the window is** is an address, `#/…`, read and written by `src/application/routes/`: a navigation pushes it and focuses the page's h1, a filter replaces it, Back and Forward are the browser's own. An address of an earlier build lands on its page and is replaced; a tab a machine lacks opens Overview.
- **A page or a tab registers itself.** The composition globs `pages/*/page.tsx` and `tabs/*/tab.tsx`, each exporting its `module` (a `PageModule` or a `TabModule`), and hands them to the shell (`shell/modules.ts`), so a page adds its folder and touches no list. A route no page draws says "No such place." in place of a page, with a link to the Command post; a test proves every route has a page (`shell/__tests__/modules.test.ts`).
- **A page reads what the shell gives it through one hook**, `usePage()` (`shell/context.tsx`), and nothing else: the fleet gateway, the clock, its route with `open` and `filter`, the tabs, `announce` for the live region, `ask` for every act, `begin` for work no code awaits (kept by the composition's work, or said in the live region when it fails), and the shell of the app when a process holds one. `useRead(follow)` follows one read of the fleet while the page shows. The overlays hand the confirmation sheet as the shell's ask; the shell's own ask, used where no overlay holds it, says the act in the live region and runs nothing (`shell/ask.tsx`). A page lot never edits `shell/`: what a page needs from the shell is a field of `PageContext`, added by the shell's lot.
- **What the frame draws is a `ShellView`** (`shell/view.ts`): the devices with their machines, the needs of now, the engine's pose and line, the operations running, and the names the breadcrumb needs. `shell/fleet.ts` forms it from the fleet gateway's reads and rules, never from the fixture directly; a read not answered yet draws nothing.

## Never

- Data read past the fleet gateway, or demo data on the engine source.
- A page listed by hand in the shell.
- A context a page reads beside `usePage()`, or a page lot's edit under `shell/`.
