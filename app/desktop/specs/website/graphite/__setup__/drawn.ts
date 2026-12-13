import type { Browser } from 'playwright';

import { website } from '../graphite.specification.ts';
import { started } from './measure.ts';
import type { Engine } from './measure.ts';

let served: Promise<string> | undefined;

/** Where the graphite build is served, asked of the specification once. */
export async function origin(): Promise<string> {
    served ??= website.visit('/graphite.html').then(({ url }) => new URL(url).origin);
    return await served;
}

const browsers = new Map<Engine, Promise<Browser>>();

/** The browser of an engine, started once for the file that asks it. */
export async function browserOf(engine: Engine): Promise<Browser> {
    const known = browsers.get(engine) ?? started(engine);
    browsers.set(engine, known);
    return await known;
}

/** Every browser a file started, closed. */
export async function closed(): Promise<void> {
    await Promise.all([...browsers.values()].map(async (browser) => (await browser).close()));
    browsers.clear();
}
