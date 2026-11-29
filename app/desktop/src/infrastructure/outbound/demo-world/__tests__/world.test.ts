import { describe, expect, test } from 'vitest';

import type { PageRead } from '../../../../application/page/document.ts';
import { series } from '../cells.ts';
import { demoWorld } from '../world.ts';
import type { Variant } from '../world.ts';

function answered(page: string, variant: Variant): PageRead {
    let heard: PageRead = { state: 'loading' };
    demoWorld(variant).read(page, (read) => {
        heard = read;
    });
    return heard;
}

function kinds(read: PageRead): string[] {
    return read.state === 'read' ? read.document.blocks.map((block) => block.kind) : [];
}

describe('world', () => {
    test('the page that opens Machine is the one of the reference: two buttons, a need, four tiles, the fleet', () => {
        // Given - the page that opens Machine, as drawn
        const read = answered('machine/overview', 'drawn');

        // Then - its head and its body are the reference's
        expect(kinds(read)).toStrictEqual(['notice', 'tiles', 'table']);
        expect(read.state === 'read' ? read.document.says : '').toBe(
            '2 Macs · 3 machines · 1 thing needs you',
        );
        expect(
            read.state === 'read' ? read.document.actions?.map((action) => action.label) : [],
        ).toStrictEqual(['New machine', 'Add a Mac']);
    });

    test('a page it holds no document for is answered absent, whatever the variant', () => {
        // Given - a page of the tree the demo world holds nothing for, as drawn and as failed
        const [drawn, failed] = [
            answered('machine/library', 'drawn'),
            answered('machine/library', 'failed'),
        ];

        // Then - no sample stands in for a page that is not built
        expect(drawn).toStrictEqual({ state: 'absent' });
        expect(failed).toStrictEqual({ state: 'absent' });
    });

    test('each variant answers the same page its own way, the head kept', () => {
        // Given - the page that opens Agent, in each variant
        const [loading, empty, failed] = [
            answered('agent/overview', 'loading'),
            answered('agent/overview', 'empty'),
            answered('agent/overview', 'failed'),
        ];

        // Then - not read yet; one blank; a notice over a blank
        expect(loading).toStrictEqual({ state: 'loading' });
        expect(kinds(empty)).toStrictEqual(['blank']);
        expect(kinds(failed)).toStrictEqual(['notice', 'blank']);
        expect(empty.state === 'read' ? empty.document.says : '').toBe(
            '6 agents · 3 teams · 2 sandboxes running',
        );
    });

    test('a declared intent is acknowledged in one sentence, and a series is the same every time', () => {
        // Given - the press of a declared button, handed to the demo world
        const told = demoWorld().intend('machines.new');

        // Then - the intent is named back, and the points of a seed never change
        expect(told).toBe('Acknowledged by the demo world, and wired to nothing yet: machines.new');
        expect(series(3, 4)).toStrictEqual(series(3, 4));
        expect(series(3, 4)).toHaveLength(4);
    });
});
