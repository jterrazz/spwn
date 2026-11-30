import { content } from '@jterrazz/test';
import type { Asked, PageDocument } from '@spwn/extension';
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { describe, expect, test } from 'vitest';

import { contributions } from '../../../src/composition/contributions.generated.ts';
import { contributed } from '../../../src/infrastructure/outbound/demo/declared.ts';
import { navigation } from '../../../src/infrastructure/outbound/demo/navigation.ts';
import { STAND_INS } from '../__setup__/stand-ins.ts';
import { website } from '../website.specification.ts';

// invariant: the documents the stand-in pages give are written where `app/specs` hands each to the kernel's check,
// invariant: which refuses one an extension could not send. Absent, the file is written from the fixture; present, it
// invariant: is held to it.
const WRITTEN = new URL('../../pages/stand-ins.json', import.meta.url);

// value: the pickers of a document, each an input of what a page is asked.
const PICKERS = ['scope', 'span', 'tabs'] as const;

// value: every stand-in that draws a page of its own, by the name of its page.
const PAGED = Object.entries(STAND_INS).flatMap(([name, standIn]) =>
    standIn.page === undefined ? [] : [[name, standIn.page] as const],
);

// value: every document a stand-in page gives: as it is first asked, then under each option of each of its pickers.
function documents(page: (asked: Asked) => PageDocument): Record<string, PageDocument> {
    const first = page({});
    const given: Record<string, PageDocument> = { '': first };
    for (const picker of PICKERS) {
        for (const option of first[picker]?.options ?? []) {
            given[`${picker}=${option.id}`] = page({ [picker]: option.id });
        }
    }
    return given;
}

// value: every page the tree of the demo lists in a space.
const LISTED = ((tree) =>
    [...tree.agent, ...tree.machine, ...tree.os].flatMap((group) =>
        group.entries.map((entry) => entry.page),
    ))(navigation(contributions, STAND_INS));

// value: the page a stand-in draws: by the space its extension is contributed to, or where the tree lists it.
function placed(name: string): string {
    const contribution = contributions.find((contributing) => contributing.name === name);
    return contribution === undefined
        ? (LISTED.find((page) => page.endsWith(`/${name}`)) ?? name)
        : contributed(contribution);
}

function written(): Record<string, Record<string, PageDocument>> {
    return Object.fromEntries(PAGED.map(([name, page]) => [name, documents(page)]));
}

describe('stand-ins', () => {
    test.runIf(!existsSync(WRITTEN))(
        'writes the documents of the stand-in pages for the kernel',
        () => {
            // Given - no file of the documents yet
            // When - every document of every stand-in page is written
            writeFileSync(WRITTEN, `${JSON.stringify(written(), undefined, 4)}\n`);

            // Then - the file holds a page
            expect(PAGED.length).toBeGreaterThan(0);
        },
    );

    test.skipIf(!existsSync(WRITTEN))(
        'the documents the kernel judges are the ones the stand-in pages give',
        () => {
            // Given - the documents of the stand-in pages, as the kernel's check reads them
            const judged: unknown = JSON.parse(readFileSync(WRITTEN, 'utf8'));

            // When - every stand-in page is asked as it is first, then under each option it offers
            const given = written();

            // Then - they are the same documents: none the kernel did not judge
            expect(given).toStrictEqual(judged);
        },
    );

    test.each(PAGED)(
        'the stand-in page %s draws the sentence of its document',
        async (name, page) => {
            // Given - the desktop on the page a stand-in draws
            const result = await website.visit(
                `/proof.html?page=${placed(name)}`,
                async (visitor) => {
                    // When - the page is drawn
                    await visitor.see(content(page({}).says, { exact: false }));
                },
            );

            // Then - nothing was refused on the way
            expect(result.errors.text).toBe('');
        },
    );
});
