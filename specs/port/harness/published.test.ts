import { resolve } from 'node:path';

import { listed } from '../__setup__/listed.ts';
import { published, publishedOf } from '../__setup__/published.ts';

const root = resolve(import.meta.dir, '../../..');

const oracle = ['engine.status'];

const stale = (call: string): string =>
    `divergences.md adds ${call}, which the port does not declare: the row is stale`;

describe('published', () => {
    test('a brick publishes the calls listed under its publishes, and none of its other lists', () => {
        // Given - a brick.yaml that needs a brick, publishes two calls, and lists inputs after them
        const manifest = [
            'name: hypervisor',
            'needs:',
            '    - core/kernel/call',
            'publishes:',
            '    calls:',
            '        - hypervisor.show',
            '        - hypervisor.other',
            '    inputs:',
            '        hypervisor.show: []',
            '',
        ].join('\n');

        // Then - its two calls, and nothing of a brick that publishes none
        expect([publishedOf(manifest), publishedOf('name: kernel\n')]).toStrictEqual([
            ['hypervisor.show', 'hypervisor.other'],
            [],
        ]);
    });

    test('the bricks of this tree publish hypervisor.show, the call the port adds', () => {
        // Given - the core of this tree
        const core = root;

        // When - the calls its bricks publish are read
        const calls = published(core);

        // Then - the call the port adds is one of them, and a call of the engine too
        expect(
            ['hypervisor.show', 'engine.status'].filter((one) => !calls.includes(one)),
        ).toStrictEqual([]);
    });

    test('a call the port adds passes only by a row of the calls it adds, never compared, and the row is stale once the oracle composes it', () => {
        // Given - `hypervisor.show` declared by the port alone, with its row; with none; and a row for a call the oracle composes
        const port = ['engine.status', 'hypervisor.show'];
        const added = listed(oracle, port, new Set(), { added: new Set(['hypervisor.show']) });
        const unrowed = listed(oracle, port, new Set());
        const composed = listed(oracle, oracle, new Set(), { added: new Set(['engine.status']) });

        // Then - the added call is not compared and differs by nothing; with no row it differs; a row of a composed call is stale
        expect([added, unrowed.differences, composed.differences]).toStrictEqual([
            { compared: ['engine.status'], differences: [] },
            ['the port declares hypervisor.show, which the oracle does not compose'],
            ['divergences.md adds engine.status, which the oracle composes: the row is stale'],
        ]);
    });

    test('a row of the calls the port adds holds while the program publishes its call, and is stale once it does not, a typo included', () => {
        // Given - a port list without `hypervisor.show`, a program that publishes it, one that does not, and a misspelt row
        const added = new Set(['hypervisor.show']);
        const program = [...oracle, 'hypervisor.show'];
        const held = listed(oracle, oracle, new Set(), { added, program });
        const gone = listed(oracle, oracle, new Set(), { added });
        const typo = listed(oracle, oracle, new Set(), {
            added: new Set(['hypervisor.shwo']),
            program,
        });

        // Then - the row holds while the program publishes the call; with none, or misspelt, it is stale
        expect([held.differences, gone.differences, typo.differences]).toStrictEqual([
            [],
            [stale('hypervisor.show')],
            [stale('hypervisor.shwo')],
        ]);
    });
});
