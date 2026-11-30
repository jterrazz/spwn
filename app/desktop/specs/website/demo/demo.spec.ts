import { content } from '@jterrazz/test';
import type { Asked, PageDocument, PageRead } from '@spwn/extension';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { describe, expect, test } from 'vitest';

import type { Engine } from '../../../src/application/gateway/engine.ts';
import { AROUND } from '../../../src/application/navigation/state.ts';
import { demoed } from '../__setup__/demoed.ts';
import { STATES } from '../__setup__/states.ts';
import { website } from '../website.specification.ts';

// invariant: every document the demo answers is written where `app/specs` hands each to the kernel's check and holds
// invariant: it to the plugging table: the call that will answer each page, and each call its buttons make. Absent,
// invariant: the file is written from the demo; present, it is held to it.
const WRITTEN = new URL('../../pages/demo.json', import.meta.url);

// invariant: the plugging table names one call for each method of the gateway; the compiler holds it to the
// invariant: methods, so a method added to `Engine` is a row missing here.
const PLUGGING = new URL('../../pages/plugging.json', import.meta.url);
const METHODS: Readonly<Record<keyof Engine, true>> = {
    act: true,
    follow: true,
    list: true,
    navigate: true,
    read: true,
};

// value: the pickers of a document, each an input of what a page is asked.
const PICKERS = ['scope', 'span', 'tabs'] as const;

// value: the keys under which a document or a navigation names a page it opens.
const OPENS = new Set(['opens', 'page']);

function opened(value: unknown, into: Set<string>): void {
    if (Array.isArray(value)) {
        for (const item of value) {
            opened(item, into);
        }
        return;
    }
    if (typeof value === 'object' && value !== null) {
        for (const [key, held] of Object.entries(value)) {
            if (OPENS.has(key) && typeof held === 'string') {
                into.add(held);
            }
            opened(held, into);
        }
    }
}

function read(engine: Engine, page: string, asked: Asked): PageRead {
    let answered: PageRead = { state: 'absent' };
    engine.read(page, asked, (heard) => {
        answered = heard;
    })();
    return answered;
}

function documented(engine: Engine, page: string): null | Record<string, PageDocument> {
    const first = read(engine, page, {});
    if (first.state !== 'read') {
        return null;
    }
    const given: Record<string, PageDocument> = { '': first.document };
    for (const picker of PICKERS) {
        for (const option of first.document[picker]?.options ?? []) {
            const under = read(engine, page, { [picker]: option.id });
            if (under.state === 'read') {
                given[`${picker}=${option.id}`] = under.document;
            }
        }
    }
    return given;
}

// value: every page of the demo a press reaches: from its navigation, the foot, the Guide and the states measured,
// value: then every page a document opens, until none is new; a page the demo writes no document for is null.
function crawled(): Record<string, null | Record<string, PageDocument>> {
    const engine = demoed('drawn');
    const queue = new Set<string>(Object.values(AROUND));
    engine.navigate((navigation) => {
        opened(navigation, queue);
    })();
    for (const state of STATES) {
        const page = new URLSearchParams(state.query.slice(1)).get('page');
        if (page !== null) {
            queue.add(page);
        }
    }
    const pages: Record<string, null | Record<string, PageDocument>> = {};
    for (const page of queue) {
        const given = documented(engine, page);
        pages[page] = given;
        opened(given, queue);
    }
    return Object.fromEntries(
        Object.entries(pages).toSorted(([one], [other]) => one.localeCompare(other)),
    );
}

describe('demo', () => {
    test.runIf(!existsSync(WRITTEN))('writes every document of the demo for the kernel', () => {
        // Given - no file of the documents yet
        // When - every page a press reaches is read, as first asked and under each option of its pickers
        mkdirSync(new URL('.', WRITTEN), { recursive: true });
        writeFileSync(WRITTEN, `${JSON.stringify(crawled(), undefined, 4)}\n`);

        // Then - the file holds a page
        expect(existsSync(WRITTEN)).toBe(true);
    });

    test.skipIf(!existsSync(WRITTEN))(
        'the documents the kernel judges are every one the demo answers',
        () => {
            // Given - the documents of the demo, as the kernel's check reads them
            const judged: unknown = JSON.parse(readFileSync(WRITTEN, 'utf8'));

            // When - every page a press reaches is read again
            const given = crawled();

            // Then - they are the same documents: none the kernel did not judge, and none it judged that is gone
            expect(given).toStrictEqual(judged);
        },
    );

    test('every page a press reaches is written by the demo, or said not built', () => {
        // Given - every page a press reaches
        const pages = crawled();

        // When - the pages with a document are counted
        const drawn = Object.values(pages).filter((given) => given !== null);

        // Then - the demo draws most of what it lets be pressed, and every measured state is among them
        expect(drawn.length).toBeGreaterThan(Object.keys(pages).length / 2);
        expect(
            STATES.map(
                (state) => new URLSearchParams(state.query.slice(1)).get('page') ?? '',
            ).filter((page) => pages[page] === undefined || pages[page] === null),
        ).toStrictEqual([]);
    });

    // invariant: the steps of the Guide are drawn over the window, in its own words, and walked by the stories of
    // invariant: `around`; every other page the demo draws is opened here.
    test.each(
        Object.entries(crawled()).flatMap(([page, given]) =>
            given?.[''] === undefined || page.startsWith(AROUND.guide)
                ? []
                : [[page, given[''].says] as const],
        ),
    )('the page %s is drawn in the window, saying its sentence', async (page, says) => {
        // Given - the desktop opened on a page a press reaches
        const result = await website.visit(
            `/proof.html?page=${encodeURIComponent(page)}`,
            async (visitor) => {
                // When - the page is drawn
                await visitor.see(content(says, { exact: false }));
            },
        );

        // Then - nothing was refused on the way
        expect(result.errors.text).toBe('');
    });

    test('the plugging table has one row per method of the gateway', () => {
        // Given - the plugging table
        const table: unknown = JSON.parse(readFileSync(PLUGGING, 'utf8'));

        // When - its methods are read
        const rows: readonly unknown[] =
            typeof table === 'object' &&
            table !== null &&
            'methods' in table &&
            Array.isArray(table.methods)
                ? table.methods
                : [];
        const methods = rows
            .map((row) =>
                typeof row === 'object' && row !== null && 'method' in row
                    ? String(row.method)
                    : '',
            )
            .toSorted();

        // Then - they are the methods of the gateway, each once
        expect(methods).toStrictEqual(Object.keys(METHODS).toSorted());
    });
});
