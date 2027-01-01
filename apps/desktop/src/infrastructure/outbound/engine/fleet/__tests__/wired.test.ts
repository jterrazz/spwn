import { readFileSync } from 'node:fs';
import { describe, expect, test } from 'vitest';

import { CALLS, engine as fleetView } from '../../../../../application/fleet/__tests__/engine.ts';
import { TERMS } from '../../../../../application/fleet/held.ts';
import type { Call } from '../../../../../application/fleet/model.ts';
import { wiredOf } from '../wired.ts';
import { line } from './bench.ts';
import { told } from './told.ts';

const NATIVE = readFileSync(
    new URL('../../../../../../native/src/next.rs', import.meta.url),
    'utf8',
);

// value: the forms the words of every act do not show, each input the window may add given.
const MORE: readonly Call[] = [
    {
        inputs: {
            add: ['@spwn/bun'],
            cpus: '4',
            disk: '60G',
            drop: ['@spwn/git'],
            extends: '@yours/base',
            image: '@spwn/ubuntu-24.04',
            memory: '8G',
            name: '@yours/web',
            own: 'true',
            seen: '6f5f',
        },
        name: 'library.change',
    },
    {
        inputs: {
            kind: 'machinefile',
            name: '@acme/web',
            seen: '6f5f',
            text: 'kind: machinefile\n',
        },
        name: 'library.new',
    },
    { inputs: { for: 'domekitchen-linux', name: 'timezone', value: 'off' }, name: 'settings.set' },
    {
        inputs: { for: 'domekitchen-linux', name: 'timezone', seen: '6f5f' },
        name: 'settings.unset',
    },
    {
        inputs: { machines: ['domekitchen-linux'], only: 'htop', seen: ['6f5f'] },
        name: 'machinefile.apply',
    },
    {
        inputs: { machines: ['domekitchen-linux'], remove: 'true', seen: ['6f5f'] },
        name: 'machinefile.apply',
    },
];

const quoted = (source = ''): string[] =>
    Array.from(source.matchAll(/"(?<name>[^"]+)"/gu), (found) => found.groups?.name ?? '');

// value: the keys the native door lets each act carry, as the `HOLDS` of next.rs lists them.
const HOLDS = new Map(
    Array.from(NATIVE.matchAll(/^ {4}\("(?<act>[^"]+)", &\[(?<keys>[^\]]*)\]\),$/gmu), (found) => [
        found.groups?.act ?? '',
        quoted(found.groups?.keys),
    ]),
);

describe('wired', () => {
    test('the native door names the arguments the window sends, and the terms of its question', () => {
        // Given - every act the window words, sent as its engine takes it
        const known = { devices: fleetView.devices };
        const sent = [...CALLS, ...MORE].flatMap((call) => wiredOf(call, known) ?? []);
        const acts = new Set(sent.map((one) => one.call));
        const asked = [
            'awake.keep',
            'awake.off',
            'library.change',
            'library.new',
            'machinefile.apply',
            'servers.enable',
            'settings.set',
        ];
        const terms = /const TERMS[^=]*= \[(?<terms>[^\]]*)\]/u.exec(NATIVE)?.groups?.terms;

        // Then - the door knows each key of each, and offers the terms of the question and no other
        expect(asked.filter((act) => !acts.has(act))).toStrictEqual([]);
        expect(
            sent.flatMap((one) =>
                Object.keys(one.input)
                    .filter((key) => HOLDS.get(one.call)?.includes(key) !== true)
                    .map((key) => `${one.call} ${key}`),
            ),
        ).toStrictEqual([]);
        expect(quoted(terms)).toStrictEqual(TERMS.map(([term]) => term));
    });

    test.each(['images.delete', 'images.update'])(
        'the native door takes the image alone as the input of %s',
        (act) => {
            // Given - what the engine reads of that act
            const keys = HOLDS.get(act);

            // Then - no answer to a doubt among them
            expect(keys).toStrictEqual(['image']);
        },
    );

    test('every act the native door lets through has its arguments named there', () => {
        // Given - the lists of acts of next.rs
        const lists = ['LIFE', 'OWN', 'FLEET_ACTS', 'WINDOW_ACTS'].flatMap((name) => {
            const list = NATIVE.split(`const ${name}:`)[1]?.split(';')[1]?.split('=')[1];
            return quoted(list);
        });
        const narrow = ['awake.keep', 'awake.off', 'servers.disable', 'servers.enable'].map((act) =>
            HOLDS.get(act),
        );

        // Then - each has a row, and a keep-awake or a server takes nothing its question does not say
        expect(lists).toContain('machines.start');
        expect(lists.filter((act) => !HOLDS.has(act))).toStrictEqual([]);
        expect(narrow).toStrictEqual([['for'], [], ['by-file'], ['machine']]);
    });

    test('keep never sends typed text to a yes-only act', async () => {
        // Given - the approval supplies text for a keep
        const { engine, fleet } = told();
        void fleet.run(
            { name: 'machines.keep', inputs: { machine: 'm2' } },
            { kind: 'typed', name: 'm2' },
        );
        await Promise.resolve();
        // Then - only the yes is carried
        expect(engine.of('machines.keep').map(({ word }) => word)).toStrictEqual([
            { confirmed: true, target: 'm2' },
        ]);
    });

    test('a rename sends the name alone, on the id of the machine', async () => {
        // Given - a local machine and the name chosen for it
        const { engine, fleet } = told();
        const ran = fleet.run(
            { name: 'machines.edit', inputs: { machine: 'm2', name: 'Lab bench' } },
            { kind: 'yes' },
        );
        await Promise.resolve();
        engine.of('machines.edit')[0]?.tell(line({ answer: {} }));

        // Then - one edit with no size, said by the new name
        expect(engine.of('machines.edit').map(({ input, word }) => [input, word])).toStrictEqual([
            [{ name: 'Lab bench' }, { confirmed: true, target: 'm2' }],
        ]);
        await expect(ran).resolves.toStrictEqual({ kind: 'done', said: 'Renamed to Lab bench' });
    });

    test('keep sends a yes but even an exactly typed rebuild never reaches the engine', async () => {
        // Given - two local machines and their ids
        const { engine, fleet } = told();
        void fleet.run({ name: 'machines.keep', inputs: { machine: 'm2' } }, { kind: 'yes' });
        const refused = fleet.run(
            { name: 'machines.rebuild', inputs: { machine: 'm1' } },
            { kind: 'typed', name: 'm1' },
        );
        await Promise.resolve();
        // Then - the target appears only in the approval
        expect(
            [...engine.of('machines.keep'), ...engine.of('machines.rebuild')].map(
                ({ call, input, word }) => [call, input, word],
            ),
        ).toStrictEqual([['machines.keep', {}, { confirmed: true, target: 'm2' }]]);
        expect(fleet.built('machines.rebuild')).toBe(false);
        await expect(refused).resolves.toStrictEqual({
            kind: 'refused',
            said: 'Not available yet.',
        });
    });

    test('a stale rebuild with a need cannot be rewritten into needs.fix', async () => {
        // Given - a previously valid target with the generic need shortcut
        const { engine, fleet } = told();
        const before = engine.asked.length;
        const call = { name: 'machines.rebuild', inputs: { machine: 'm1', need: 'rebuild-m1' } };
        const answer = await fleet.run(call, { kind: 'typed', name: 'm1' });
        // Then - neither a direct call nor an indirect fix is sent
        expect(fleet.built(call.name, call)).toBe(false);
        expect(answer).toStrictEqual({
            kind: 'refused',
            said: 'Not available yet.',
        });
        expect(engine.asked.slice(before)).toStrictEqual([]);
    });

    test('a rebuild in the wrong form is never asked', async () => {
        // Given - an engine and the obsolete name input
        const { engine, fleet } = told();
        const before = engine.asked.length;
        const ran = await fleet.run(
            { inputs: { name: 'dev' }, name: 'machines.rebuild' },
            { kind: 'typed', name: 'dev' },
        );

        // Then - nothing asked
        expect(ran).toStrictEqual({
            kind: 'refused',
            said: 'Not available yet.',
        });
        expect(engine.asked.slice(before)).toStrictEqual([]);
        expect(fleet.built('machines.rebuild')).toBe(false);
        expect(
            fleet.built('machines.rebuild', { inputs: { name: 'dev' }, name: 'machines.rebuild' }),
        ).toBe(false);
    });
});
