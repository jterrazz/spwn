# Spwn Workshop

Inspect the desktop design system with the same browser Workshop used by the design kit. All product examples use fixture values. The host has no connection to a running machine.

## Start the developer interface

Use Node 24 and pnpm from the Spwn root. The desktop and the Workshop use the same version of `@jterrazz/design`.

```sh
pnpm install --frozen-lockfile
sh workshop/prepare.sh
pnpm --filter @spwn/workshop-host start
```

The live Workshop runs locally. The browser review is a separate static reader of the same declarations, built with `node_modules/.bin/vite build --mode review` here. It contains no live Workshop bridge. It supports light and dark themes, editable primitive props, named states, a motion timeline, token previews, search and deep links. It can log interaction requests. The full source inspector and device tools belong to the live Workshop.

## Verify the desktop and review together

Run these commands from the Spwn root.

```sh
pnpm --filter @spwn/workshop-host exec playwright install chromium webkit
sh workshop/review.sh
```

The script assembles the fixture-only desktop and the static catalogue in `.artifacts/design-review`. It serves them on loopback for the duration of the checks. Set REVIEW_PORT to select another port. The checks exercise navigation across hosts and guests, extension tabs, both dialogs, drafts, templates and images. They open all 51 scenarios and render each named component state in Chromium and WebKit. They never operate a live engine.

## Ownership

The desktop and the Workshop share Graphite through `@spwn/components`. Vite and the CLI derive inspector values from the same desktop stylesheet at load time. The button adapter maps Spwn weights to the web kit. Float maps theme roles to desktop CSS variables. The UI boundary accepts the web kit, React and local view modules. Routing, engine reads and command dispatch belong to the window. Keep Workshop declarations and the fixture host out of release builds.

Machinefiles saves drafts for the current window. Choose **Copy YAML** and paste the text into a file to keep a draft after closing the window. Spawning from a template uses the installed original. Drafts never silently replace a registered Machinefile.

Update the package in both workspace manifests together and regenerate the lockfile.

## Update a design page

Edit the guidance above the generated inventory in [Graphite](kit/DESIGN.md) or [Spwn](spwn/DESIGN.md). Run the matching command from the Workshop directory. The preparation script verifies both pages.

```sh
pnpm exec design design --project graphite
pnpm exec design design --project spwn
```

The two inspection journeys in `spwn/specs/journeys` run on the same view as the catalogue. The device journey checks measured CPU and memory. The stopped guest journey checks that neither reading leaks into the guest. Both verify a single inspection request. Add product vocabulary in `__setup__` and use the same declaration in the browser test and the live stage.

## Add a design declaration

Put the typed definition beside its subject in
`src/<layer>/<name>/__design__/<name>.design.tsx` within the kit or product.
Import the component into the declaration. Keep the reverse dependency out of
production. Put render assertions in `__tests__` and cross-screen behavior
under `spwn/specs/journeys`. Keep the topic and stable component ID when moving a
story so links and journey targets survive.

From this directory, preview remaining moves with
`pnpm exec design migrate --project spwn` or
`pnpm exec design migrate --project graphite`. Append `--write` to apply
a reviewed move. Run the same command again and expect no remaining moves.
