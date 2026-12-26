import { mkdirSync, writeFileSync } from 'node:fs';
import { stripVTControlCharacters } from 'node:util';
import type { Browser, Page } from 'playwright';
import { onTestFailed, onTestFinished } from 'vitest';

import { opened as open } from './measure.ts';
import type { Measured, Opened } from './measure.ts';
import { FRAME } from './state.ts';
import type { Width } from './state.ts';

// value: where the evidence of a red story is left, in the outputs of the desktop: its picture and why it is red.
const KEPT = new URL('../../../../../../.artifacts/desktop/stories/red/', import.meta.url);

// value: the most a picture is waited for, in milliseconds: a story that failed keeps its own words without one.
const TAKEN = 5000;

async function taken(page: Page): Promise<Buffer | undefined> {
    try {
        return await page.screenshot({ timeout: TAKEN });
    } catch {
        return undefined;
    }
}

// invariant: keep the last page open until the verdict so a passing story needs no picture. A page the story
// invariant: closes early must be pictured while it is still there, in case a later assertion fails.
/** A page opened as a measure opens it, whose picture is kept beside the reasons when the story asking it fails. */
export async function opened(browser: Browser, width: Width): Promise<Opened> {
    const window = await open(browser, width);
    const context = window.page.context();
    const close = context.close.bind(context);
    const pictures: Buffer[] = [];
    const picture = async (): Promise<void> => {
        const one = pictures.length === 0 ? await taken(window.page) : undefined;
        if (one !== undefined) {
            pictures.push(one);
        }
    };
    context.close = async (options) => {
        await picture();
        await close(options);
    };
    onTestFinished(async ({ task }) => {
        if (!window.page.isClosed()) {
            if (task.result?.state !== 'pass' || window.errors.length > 0) {
                await picture();
            }
            await close();
        }
        // invariant: an error is heard until the page is closed, whatever its story read before.
        if (task.result?.state === 'pass' && window.errors.length > 0) {
            throw new Error(`errors: ${window.errors.join(' / ')}`);
        }
    });
    onTestFailed(async ({ task }) => {
        await picture();
        // value: the group says the browser of a story whose own name does not.
        const told = `${task.suite?.name ?? ''} ${task.name}`.trim();
        const name = told.replaceAll(/[^\w.-]+/gu, '-').slice(0, 120);
        const why = (task.result?.errors ?? []).map(({ diff, message }) =>
            [message, diff ?? ''].join('\n'),
        );
        mkdirSync(KEPT, { recursive: true });
        const said = stripVTControlCharacters(why.join('\n\n'));
        writeFileSync(new URL(`${name}.txt`, KEPT), `${told}\n\n${said}\n`);
        for (const one of pictures) {
            writeFileSync(new URL(`${name}.png`, KEPT), one);
        }
    });
    return window;
}

/** Each part of a page that differs from its reference outlined: dashed where it was recorded, solid where it is. */
export async function outlined(
    page: Page,
    rows: readonly string[],
    sides: { readonly drawn: Measured; readonly reference: Measured },
): Promise<void> {
    const parts = [...new Set(rows.map((row) => row.split(/[.:]/u)[0] ?? ''))];
    const boxes = parts.flatMap((part) =>
        (['reference', 'drawn'] as const).map((side) => ({
            line: side === 'reference' ? '2px dashed #ffb020' : '2px solid #ff3b7f',
            place: ['x', 'y', 'w', 'h'].map((edge) => sides[side].flat[`${part}.${edge}`]),
        })),
    );
    await page.evaluate(
        ({ drawn, frame }) => {
            const from = (document.querySelector(frame) ?? document.body).getBoundingClientRect();
            for (const { line, place } of drawn) {
                const [x, y, w, h] = place;
                if (x !== undefined && y !== undefined && w !== undefined && h !== undefined) {
                    const box = document.createElement('div');
                    box.style.cssText = `position:fixed;z-index:2147483647;pointer-events:none;box-sizing:border-box;border:${line};left:${String(from.left + x)}px;top:${String(from.top + y)}px;width:${String(w)}px;height:${String(h)}px`;
                    document.body.append(box);
                }
            }
        },
        { drawn: boxes, frame: FRAME },
    );
}
