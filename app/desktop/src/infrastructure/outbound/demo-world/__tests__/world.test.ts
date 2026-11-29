import { describe, expect, test } from 'vitest';

import type { Asked, Contribution, Navigation } from '../../../../application/gateway/engine.ts';
import type { PageRead } from '../../../../application/page/document.ts';
import { demoWorld } from '../world.ts';
import type { Variant } from '../world.ts';

// value: two extensions as a program would list them, one the demo world writes a page for and one it does not.
const LISTED: readonly Contribution[] = [
    { name: 'measures', space: 'machine', title: 'Activity' },
    { name: 'unknown', space: 'machine', title: 'Unknown' },
];

function answered(page: string, variant: Variant, asked: Asked = {}): PageRead {
    let heard: PageRead = { state: 'loading' };
    demoWorld(variant, LISTED).read(page, asked, (read) => {
        heard = read;
    });
    return heard;
}

function kinds(read: PageRead): string[] {
    return read.state === 'read' ? read.document.blocks.map((block) => block.kind) : [];
}

function rows(read: PageRead): number[] {
    return read.state === 'read'
        ? read.document.blocks.flatMap((block) =>
              block.kind === 'table' ? [block.rows.length] : [],
          )
        : [];
}

describe('world', () => {
    test('the page that opens Machine is the one of the reference: two calls, a need, four tiles, the fleet', () => {
        // Given - the page that opens Machine, as drawn
        const read = answered('machine/overview', 'drawn');

        // Then - its head and its body are the reference's, its buttons calls of the command line
        expect(kinds(read)).toStrictEqual(['notice', 'tiles', 'table']);
        expect(read.state === 'read' ? read.document.says : '').toBe(
            '2 Macs · 3 machines · 1 thing needs you',
        );
        expect(
            read.state === 'read'
                ? read.document.actions?.map((action) => action.kind === 'call' && action.call)
                : [],
        ).toStrictEqual(['machines.create', 'devices.pair']);
    });

    test('the tree lists the extensions the program contributes, in its order, and writes none of its own', () => {
        // Given - the navigation of a world handed two contributions
        let heard: Navigation | undefined;
        demoWorld('drawn', LISTED).navigate((navigation) => {
            heard = navigation;
        });

        // Then - the group of Machine is those two, by the page of each, and OS, which none adds to, has no group
        expect(heard?.machine.at(-1)).toStrictEqual({
            entries: [
                { label: 'Activity', mark: 'pulse', nested: false, page: 'machine/measures' },
                { label: 'Unknown', mark: 'grid', nested: false, page: 'machine/unknown' },
            ],
            title: 'Extensions',
            unread: undefined,
        });
        expect(heard?.os.map((group) => group.title)).toStrictEqual([
            undefined,
            'Work',
            'Knowledge',
        ]);
    });

    test('a page it writes nothing for is answered absent, whatever the variant', () => {
        // Given - the page of an extension the demo world writes nothing for, as drawn and as failed
        const [drawn, failed] = [
            answered('machine/unknown', 'drawn'),
            answered('machine/unknown', 'failed'),
        ];

        // Then - no sample stands in for a page that is not built
        expect(drawn).toStrictEqual({ state: 'absent' });
        expect(failed).toStrictEqual({ state: 'absent' });
    });

    test('each variant answers a page as an engine would, and writes no sentence of its state', () => {
        // Given - the page that opens Agent, in each variant
        const [loading, empty, failed] = [
            answered('agent/overview', 'loading'),
            answered('agent/overview', 'empty'),
            answered('agent/overview', 'failed'),
        ];

        // Then - not read yet; read, with no block; not answered in five seconds, the head it gave last kept
        expect(loading).toStrictEqual({ state: 'loading' });
        expect(kinds(empty)).toStrictEqual([]);
        expect(empty.state === 'read' ? empty.document.says : '').toBe(
            '6 agents · 3 teams · 2 sandboxes running',
        );
        expect(failed).toMatchObject({ after: 5, document: { blocks: [] }, state: 'unanswered' });
    });

    test('a span asked draws another series, and a scope asked keeps the rows of one machine', () => {
        // Given - the page that measures, as it opens, over another span, and over one machine
        const page = 'machine/measures';
        const [opened, hour, one] = [
            answered(page, 'drawn'),
            answered(page, 'drawn', { span: '1h' }),
            answered(page, 'drawn', { scope: 'linux-dev' }),
        ];

        // Then - the span says itself and moves the series; the scope keeps one machine and its one process
        expect(hour.state === 'read' ? hour.document.says : '').toBe(
            'This Mac and 2 running machines · last 1 h',
        );
        expect(hour).not.toStrictEqual(opened);
        expect(rows(opened)).toStrictEqual([5, 4]);
        expect(rows(one)).toStrictEqual([1, 1]);
        expect(one.state === 'read' ? one.document.scope?.picked : '').toBe('linux-dev');
    });

    test('a call is acknowledged a moment later, and refused in the variant that refuses', async () => {
        // Given - the same call made in a world that acknowledges and in one that refuses
        const call = { arguments: {}, call: 'machines.stop', target: 'linux-dev' };
        const [done, refused] = await Promise.all([
            demoWorld('drawn', LISTED).act(call),
            demoWorld('refusing', LISTED).act(call),
        ]);

        // Then - each names the call and what it was made on, and neither did anything
        expect(done).toStrictEqual({
            says: 'Acknowledged by the demo world, and wired to nothing: machines.stop on linux-dev',
            state: 'done',
        });
        expect(refused).toStrictEqual({
            state: 'refused',
            why: 'The demo world refuses every call in this variant: machines.stop on linux-dev',
        });
    });
});
