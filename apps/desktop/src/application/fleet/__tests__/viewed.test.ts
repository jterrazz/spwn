import { describe, expect, test } from 'vitest';

import { libraryOf } from '../../../infrastructure/outbound/engine/fleet/documents.ts';
import { commandOf } from '../commands.ts';
import { checked } from '../viewed.ts';
import { call, engine, unservedFile } from './engine.ts';

const LAB = 'domekitchen-linux';

const row = (id: string, name: string, area: string) => ({
    area,
    at: engine.now,
    check: id,
    fix: { where: 'Machinefile' },
    have: 'off',
    id,
    name,
    state: 'fail' as const,
    want: 'on',
});

describe('viewed', () => {
    test('a check asked again is named by its title, and a program by its own name', () => {
        // Given - a check and a program the Library both titles, and a check it does not
        const files = [
            { name: '@spwn/clock-synced', summary: '', title: 'Clock check' },
            { name: '@spwn/node', summary: '', title: 'Node for the web' },
        ];
        const sources = [{ source: 'spwn', kinds: [{ kind: 'plugin', files }] }];
        const checks = [
            row('clock-synced', 'clock-synced', 'Settings'),
            row('p:node', 'node', 'Programs'),
            row('browser-ready', 'browser-ready', 'Settings'),
        ];
        const view = {
            ...engine,
            library: libraryOf({ sources }) ?? [],
            machinefiles: { [LAB]: { ...unservedFile(LAB), checks } },
        };
        const asked = checks.map(({ id }) => call('checks.run', { machine: LAB, only: id }));
        const command = commandOf(asked[0] ?? call('', {}), () => true);

        // Then - in the question alone: the command keeps the id
        expect(asked.map((one) => checked(one, view).title)).toStrictEqual([
            'Check Clock check again?',
            'Check node again?',
            'Check Browser check again?',
        ]);
        expect(JSON.stringify(command)).toContain('--only clock-synced');
    });
});
