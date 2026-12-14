import type { Browser } from 'playwright';

import { started } from './measure.ts';
import type { Engine } from './measure.ts';

/** The specification that serves the proof build, as far as a measure asks it. */
export type Site = { readonly visit: (path: string) => Promise<{ readonly url: string }> };

// invariant: never kept: files share a worker's modules, and an earlier file's server is gone.
/** Where the new window is served now, asked of its specification. */
export async function originOf(site: Site): Promise<string> {
    const { url } = await site.visit('/graphite.html');
    return new URL(url).origin;
}

const browsers = new Map<Engine, Browser>();

/** The browser of an engine, started once for the file that asks it. */
export async function browserOf(engine: Engine): Promise<Browser> {
    const known = browsers.get(engine) ?? (await started(engine));
    browsers.set(engine, known);
    return known;
}

/** Every browser a file started, closed. */
export async function closed(): Promise<void> {
    for (const browser of browsers.values()) {
        await browser.close();
    }
    browsers.clear();
}
