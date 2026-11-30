import { existsSync, writeFileSync } from 'node:fs';
import { describe, expect, test } from 'vitest';

import { STATES } from '../__setup__/states.ts';
import type { State } from '../__setup__/states.ts';
import { website } from '../website.specification.ts';
import { filed, measured, paged, started } from './__setup__/probe.ts';
import type { Engine } from './__setup__/probe.ts';

// value: the page a state is recorded from, never committed: the reference, or the target it was accepted from.
function source(state: State): URL {
    return new URL(`reference/${state.target ?? 'page'}.html`, import.meta.url);
}

// invariant: a state is recorded again only when the page it is recorded from was copied beside the records, so a
// invariant: target recorded alone leaves every other record as it was.
const COPIED = STATES.filter((state) => existsSync(source(state)));

// value: the size the reference is drawn at to be recorded.
const SHEET = { height: 900, width: 1440 };

async function record(engine: Engine): Promise<number> {
    const browser = await started(engine);
    try {
        const page = await paged(browser, SHEET);
        let opened = '';
        for (const state of COPIED) {
            const from = source(state).href;
            if (from !== opened) {
                await page.goto(from, { waitUntil: 'load' });
                await page.evaluate(async () => {
                    await document.fonts.ready;
                });
                await page.waitForTimeout(800);
                opened = from;
            }
            const frame = `#${state.id} .win`;
            await page.locator(frame).scrollIntoViewIfNeeded();
            const read = await measured(page, frame, 'reference');
            writeFileSync(filed(state, engine), `${JSON.stringify(read, undefined, 4)}\n`);
        }
        return COPIED.length;
    } finally {
        await browser.close();
    }
}

describe('record', () => {
    test.skipIf(COPIED.length === 0)(
        'records every state whose page was copied, in each browser, and the proof opens each of them',
        async () => {
            // Given - the pages copied beside the records, each state of them recorded in the two browsers
            const written = [await record('cr'), await record('wk')];
            const errors: string[] = [];
            for (const state of COPIED) {
                const opened = await website.visit(`/proof.html${state.query}`);
                errors.push(opened.errors.text);
            }

            // Then - each browser recorded every state copied, and the proof opened each with nothing going wrong
            expect(written).toStrictEqual([COPIED.length, COPIED.length]);
            expect(errors).toStrictEqual(COPIED.map(() => ''));
        },
    );
});
