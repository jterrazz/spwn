import tauri from '../../../../native/tauri.conf.json' with { type: 'json' };
import { cut, overflows, unreached, unseen } from './checks.ts';
import { browserOf, originOf } from './drawn.ts';
import type { Site } from './drawn.ts';
import { builtAt, opened } from './measure.ts';
import type { Engine } from './measure.ts';
import type { State } from './state.ts';
import { STATES } from './states.ts';

// value: the smallest the window goes, as its process holds it.
const [{ minHeight: height, minWidth: width } = { minHeight: 0, minWidth: 0 }] = tauri.app.windows;

// value: every page and layer of the window drawn at a desk, as its lot opens it.
const DRAWN = STATES.filter(
    ({ lot, widths }) => lot !== 'foundation' && lot !== 'harness' && widths.includes(1440),
);

// value: the pages as an engine that leaves fields out answers them, with no chart to wait for.
const SPARE = DRAWN.filter(({ press, route }) => press === undefined && route.startsWith('#/')).map(
    ({ awaits: _, ...state }) => ({ ...state, route: `?unserved${state.route}` }),
);

export const FLOORS = [
    ...DRAWN.map((state) => ({ name: `${state.lot} ${state.id}`, state })),
    ...SPARE.map((state) => ({ name: `${state.lot} ${state.id} unserved`, state })),
];

// value: what the smallest window does to a state, gone through by Tab before anything scrolls it.
export async function squeezed(site: Site, engine: Engine, state: State) {
    const { errors, page } = await opened(await browserOf(engine), 1440);
    await page.setViewportSize({ height, width });
    await builtAt(page, await originOf(site), state);
    const tabbed = await unseen(page);
    const found = {
        cut: await cut(page),
        errors,
        sideways: await overflows(page),
        unreached: await unreached(page),
        unseen: tabbed,
    };
    await page.context().close();
    return found;
}
