import type { Browser } from 'playwright';

import { started } from './measure.ts';
import type { Engine } from './measure.ts';

let served: string | undefined;

/** The specification that serves the graphite build, as far as a measure asks it. */
export type Site = { readonly visit: (path: string) => Promise<{ readonly url: string }> };

/** Where the graphite build is served, asked of its specification once. */
export async function originOf(site: Site): Promise<string> {
    if (served === undefined) {
        const { url } = await site.visit('/graphite.html');
        served = new URL(url).origin;
    }
    return served;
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
