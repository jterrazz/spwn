import { existsSync, writeFileSync } from 'node:fs';
import { describe, expect, test } from 'vitest';

import { website } from '../website.specification.ts';
import { filed, measured, paged, started } from './__setup__/probe.ts';
import type { Engine } from './__setup__/probe.ts';
import { STATES } from './__setup__/states.ts';

// value: the page of the reference, copied beside its records to record them again; it is never committed.
const REFERENCE = new URL('reference/page.html', import.meta.url);

// value: the size the reference is drawn at to be recorded.
const SHEET = { height: 900, width: 1440 };

async function record(engine: Engine): Promise<number> {
    const browser = await started(engine);
    try {
        const page = await paged(browser, SHEET);
        await page.goto(REFERENCE.href, { waitUntil: 'load' });
        await page.evaluate(async () => {
            await document.fonts.ready;
        });
        await page.waitForTimeout(800);
        for (const state of STATES) {
            const frame = `#${state.id} .win`;
            await page.locator(frame).scrollIntoViewIfNeeded();
            const read = await measured(page, frame, 'reference');
            writeFileSync(filed(state, engine), `${JSON.stringify(read, undefined, 4)}\n`);
        }
        return STATES.length;
    } finally {
        await browser.close();
    }
}

describe('record', () => {
    test.skipIf(!existsSync(REFERENCE))(
        'records every state of the reference in each browser, and the proof opens each of them',
        async () => {
            // Given - the page of the reference, copied beside its records, recorded in the two browsers
            const written = [await record('cr'), await record('wk')];
            const errors: string[] = [];
            for (const state of STATES) {
                const opened = await website.visit(`/proof.html${state.query}`);
                errors.push(opened.errors.text);
            }

            // Then - each browser recorded every state, and the proof opened each with nothing going wrong
            expect(written).toStrictEqual([STATES.length, STATES.length]);
            expect(errors).toStrictEqual(STATES.map(() => ''));
        },
    );
});
