import { resolve } from 'node:path';

import { listed } from '../__setup__/differential.ts';
import { published, publishedOf } from '../__setup__/published.ts';

const root = resolve(import.meta.dir, '../../..');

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
        // When - the calls the core's bricks publish are read
        const calls = published(root);

        // Then - the call the port adds is one of them, and a call of the engine too
        expect([calls.includes('hypervisor.show'), calls.includes('engine.status')]).toStrictEqual([
            true,
            true,
        ]);
    });

    test('a row of the calls the port adds holds while the program publishes its call, beside the list compared', () => {
        // Given - a port list without `hypervisor.show`, and the program's bricks publishing it
        const oracle = ['engine.status'];
        const rows = new Set(['hypervisor.show']);
        const held = listed(oracle, oracle, new Set(), new Set(), rows, [
            ...oracle,
            'hypervisor.show',
        ]);
        const gone = listed(oracle, oracle, new Set(), new Set(), rows, oracle);

        // Then - the row holds while the program publishes the call, and is stale once it does not
        expect([held.differences, gone.differences]).toStrictEqual([
            [],
            ['divergences.md adds hypervisor.show, which the port does not declare: the row is stale'],
        ]);
    });
});
