import { readFileSync } from 'node:fs';
import { describe, expect, test, vi } from 'vitest';

import type { Engine } from '../../../../application/gateway/engine.ts';
import type { Block, PageDocument, PageRead } from '../../../../application/page/document.ts';
import {
    droppedEngine,
    replayedEngine,
    unansweredEngine,
    unlistedEngine,
    unsummedEngine,
} from '../replayed.ts';

const OPENING = 'machine/overview';

type Paged = {
    readonly close: () => void;
    readonly heard: () => PageRead | undefined;
};

function paged(engine: Engine, page: string): Paged {
    let heard: PageRead | undefined;
    const close = engine.read(page, {}, (read) => {
        heard = read;
    });
    return { close, heard: () => heard };
}

async function documented(engine: Engine): Promise<PageDocument> {
    const read = paged(engine, OPENING);
    const document = await vi.waitFor(() => {
        const heard = read.heard();
        if (heard?.state !== 'read') {
            throw new Error(`the page is ${heard?.state ?? 'unheard'}`);
        }
        return heard.document;
    });
    read.close();
    return document;
}

function tabled(document: PageDocument, title: string): Extract<Block, { kind: 'table' }> {
    const found = document.blocks.find(
        (block): block is Extract<Block, { kind: 'table' }> =>
            block.kind === 'table' && block.title === title,
    );
    if (found === undefined) {
        throw new Error(`no table is titled ${title}`);
    }
    return found;
}

const EXPECTED = readFileSync(
    new URL('../../../../../specs/pages/machine-overview.two-macs.json', import.meta.url),
    'utf8',
);

describe('pages', () => {
    test('answers the expected document of the opening page for the world of two Macs', async () => {
        // Given - the recorded world of two Macs, where two things need the owner
        const engine = await replayedEngine('two-macs');

        // When - the opening page of Machine is read
        const document = await documented(engine);

        // Then - written as a file is, a figure or a series it has not left out, it is the expected document
        const written: unknown = JSON.parse(JSON.stringify(document, undefined, 4));
        expect(written).toStrictEqual(JSON.parse(EXPECTED));
    });

    test('says a stopped engine once: one line in place of its figures and briefs, then the fleet in its own words', async () => {
        // Given - the recorded world whose engine answers that it is stopped
        const engine = await replayedEngine('engine-stopped');

        // When - the opening page is read
        const document = await documented(engine);

        // Then - one line stands for what is not read, no figure, nothing said to wait, the fleet in the engine's words
        expect(document.says).toBe(
            'The engine is stopped. Your VMs do not run and nothing is shared until it starts.',
        );
        expect(document.blocks[0]).toStrictEqual({
            briefs: [],
            kind: 'briefs',
            none: 'Not read: the figures of this Mac and the rest of its summary. They return when the engine starts.',
        });
        expect(
            document.blocks.map((block) => ('title' in block ? block.title : block.kind)),
        ).toStrictEqual(['briefs', 'Fleet']);
        expect(
            tabled(document, 'Fleet').rows.map((cells) => {
                const state = cells[2];
                return state?.kind === 'badge' ? state.text : '';
            }),
        ).toStrictEqual([
            'Engine stopped.',
            'api is stopped.',
            'linux-1 is stopped.',
            'Engine running. Never sleeps.',
            'Healthy.',
        ]);
    });

    test('says a list of machines the engine refused by its mark, and claims no words of the engine', async () => {
        // Given - the recorded world where the record of a machine cannot be read
        const engine = await replayedEngine('record-unreadable');
        const read = paged(engine, OPENING);

        // When - the opening page is read until the engine has marked its list
        const none = await vi.waitFor(() => {
            const heard = read.heard();
            const said = heard?.state === 'read' ? tabled(heard.document, 'Fleet').none : '';
            expect(said).toContain('marked');
            return said;
        });
        read.close();

        // Then - the fleet says it was not read, with the mark of the engine and no cause the stream did not carry
        expect(none).toBe(
            'Not read. The engine marked its list of machines failed, and sent no cause.',
        );
    });

    test('draws the page with its machines said unread while the engine has not listed them', async () => {
        // Given - an engine that runs and has not read its machines
        const engine = await unlistedEngine('two-macs');

        // When - the opening page is read
        const document = await documented(engine);

        // Then - the fleet holds no row and says so in the words of the navigation, and the tiles are drawn
        expect(tabled(document, 'Fleet')).toMatchObject({
            none: 'Not read from the engine yet',
            rows: [],
        });
        expect(document.blocks.some((block) => block.kind === 'tiles')).toBe(true);
    });

    test('carries the tone and the line the engine gives for a Mac it does not see', async () => {
        // Given - the recorded world where the second Mac has not been seen for hours
        const engine = await replayedEngine('mini-offline');

        // When - the opening page is read
        const document = await documented(engine);

        // Then - the row of that Mac is under the warning of the engine, with the line the engine said
        const row = tabled(document, 'Fleet').rows.find(
            ([named]) => named?.kind === 'named' && named.label === 'mac-mini',
        );
        expect(row?.[2]).toMatchObject({ kind: 'badge', tone: 'warn' });
        expect(row?.[3]).toStrictEqual({
            kind: 'text',
            quiet: true,
            text: 'Nothing proves it is down: it may be asleep, or off your network.',
        });
    });

    test('stays loading while the engine runs and has not read what it says of this Mac', async () => {
        // Given - an engine that runs and has not read its summary
        const engine = await unsummedEngine('two-macs');
        const lines: string[] = [];
        const unfollow = engine.follow((line) => {
            lines.push(line.state);
        });

        // When - the opening page is read until the engine is said to run
        const read = paged(engine, OPENING);
        await vi.waitFor(() => {
            expect(lines.at(-1)).toBe('running');
        });

        // Then - the page is still loading: nothing is said in place of what was not read
        expect(read.heard()).toStrictEqual({ state: 'loading' });
        unfollow();
        read.close();
    });

    test('answers at once, loading, while no engine answers', () => {
        // Given - no engine answering
        const engine = unansweredEngine('/Users/you/engine.sock');

        // When - the opening page is read
        const read = paged(engine, OPENING);

        // Then - it was answered before the read returned, and nothing was read
        expect(read.heard()).toStrictEqual({ state: 'loading' });
        read.close();
    });

    test('says a document kept from the moment the engine stops answering', async () => {
        // Given - an engine that runs, then stops answering
        const engine = await droppedEngine('two-macs', '/Users/you/engine.sock', 150);
        const kept: { readonly at: string | undefined; readonly kept: boolean }[] = [];

        // When - the opening page is read until it is said kept
        const close = engine.read(OPENING, {}, (read) => {
            if (read.state === 'read') {
                kept.push({ at: read.at, kept: read.kept });
            }
        });
        await vi.waitFor(() => {
            expect(kept.at(-1)?.kept).toBe(true);
        });
        close();

        // Then - it was read first as the engine's answer, and kept after, with the instant the engine read it
        expect(kept[0]).toStrictEqual({ at: '2026-11-04T10:00:00Z', kept: false });
        expect(kept.at(-1)).toStrictEqual({ at: '2026-11-04T10:00:00Z', kept: true });
    });

    test('gives no document for any other page', async () => {
        // Given - the recorded world of two Macs
        const engine = await replayedEngine('two-macs');

        // When - the Library of Machine is read
        const read = paged(engine, 'machine/library');

        // Then - it is answered absent at once
        expect(read.heard()).toStrictEqual({ state: 'absent' });
        read.close();
    });
});
