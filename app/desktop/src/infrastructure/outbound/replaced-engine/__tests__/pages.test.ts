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
    const close = engine.read(page, (read) => {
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

const EXPECTED: unknown = JSON.parse(
    readFileSync(
        new URL('../../../../../specs/pages/machine-overview.two-macs.json', import.meta.url),
        'utf8',
    ),
);

describe('pages', () => {
    test('answers the expected document of the opening page for the world of two Macs', async () => {
        // Given - the recorded world of two Macs, where two things need the owner
        const engine = await replayedEngine('two-macs');

        // When - the opening page of Machine is read
        const document = await documented(engine);

        // Then - it is the expected document: every word and count in it is one the engine gave
        expect(document).toStrictEqual(EXPECTED);
    });

    test('says what the engine says when it is stopped, and that it needs the owner', async () => {
        // Given - the recorded world whose engine answers that it is stopped
        const engine = await replayedEngine('engine-stopped');

        // When - the opening page is read
        const document = await documented(engine);

        // Then - its sentence and its first notice are the engine's own
        expect(document.says).toBe(
            'The engine is stopped. Your VMs do not run and nothing is shared until it starts.',
        );
        expect(document.blocks[0]).toStrictEqual({
            detail: 'Overview · macbook-pro',
            kind: 'notice',
            title: 'Engine stopped',
            tone: 'warn',
        });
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
        const kept: boolean[] = [];

        // When - the opening page is read until it is said kept
        const close = engine.read(OPENING, (read) => {
            if (read.state === 'read') {
                kept.push(read.kept);
            }
        });
        await vi.waitFor(() => {
            expect(kept.at(-1)).toBe(true);
        });
        close();

        // Then - it was read first as the engine's answer, and kept after
        expect(kept[0]).toBe(false);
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
