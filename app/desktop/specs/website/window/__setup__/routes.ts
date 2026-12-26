import { failing } from './checks.ts';
import { browserOf } from './drawn.ts';
import { opened } from './kept.ts';
import { builtAt } from './measure.ts';
import type { Engine } from './measure.ts';
import { budgetAt } from './state.ts';
import type { State, Width } from './state.ts';
import { STATES } from './states.ts';
import { staying } from './stayed.ts';

// value: each route a states file lists, once, under the smallest budget any of its states gives it at a width.
function budgetOf(route: string, width: Width): number | undefined {
    const budgets = STATES.filter((state) => state.route === route).flatMap((state) =>
        state.budget === undefined ? [] : [budgetAt(state.budget, width)],
    );
    return budgets.length === 0 ? undefined : Math.min(...budgets);
}

export const ROUTES = [...new Map(STATES.map((state) => [state.route, state])).values()];

// invariant: every route is checked twice: on the fixture as the demo draws it, and on the fixture answering as the
// invariant: engine does today (`?unserved`: what no engine call serves is unserved), where no demo page exists to
// invariant: measure against, so the v9 checks alone hold it, on the page as it opens, nothing pressed. The self-test
// invariant: page has one source and is checked once.
const SOURCES = [
    ['', ''],
    ['?unserved', ' unserved'],
] as const;

// value: a state on a source that serves less: nothing pressed, and no later answer to wait for.
function unserved({ awaits: _, ...state }: State, asked: string): State {
    return { ...state, press: [], route: `${asked}${state.route}` };
}

// value: every route on each of its sources at each width, in one browser.
export function checkedIn(engine: Engine) {
    return ROUTES.flatMap((state) =>
        SOURCES.filter(([asked]) => asked === '' || state.route.startsWith('#/')).flatMap(
            ([asked, said]) =>
                ([1440, 390] as const).map((width) => ({
                    budget: budgetOf(state.route, width),
                    engine,
                    name: `${state.route === '' ? '(home)' : state.route}${said} ${engine} ${String(width)}`,
                    state: asked === '' ? state : unserved(state, asked),
                    // value: one story of each page in each browser watches it once it is ready.
                    stays: asked === '' && width === 1440,
                    width,
                })),
        ),
    );
}

// value: the v9 checks a route fails, drawn in its browser at its width.
export async function failuresOf(
    site: URL,
    { budget, engine, state, stays, width }: ReturnType<typeof checkedIn>[number],
): Promise<readonly string[]> {
    const { errors, page } = await opened(await browserOf(engine), width);
    await builtAt(page, site.origin, state);
    return await (stays ? staying : failing)(page, { budget, errors });
}
