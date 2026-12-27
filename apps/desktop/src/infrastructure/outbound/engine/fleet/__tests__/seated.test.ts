import { describe, expect, test } from 'vitest';

import type { Answer } from '../../../../../application/fleet/gateway.ts';
import type { Call } from '../../../../../application/fleet/model.ts';
import { line } from './bench.ts';
import { told } from './told.ts';

const MARK = '0123456789abcdef';
const yes: Answer = { kind: 'yes' };
const typed = (name: string): Answer => ({ kind: 'typed', name });

const ACTS: readonly (readonly [Call, Answer, object, object, string])[] = [
    [
        { inputs: { account: 'gh', on: 'm1' }, name: 'accounts.sign-out' },
        yes,
        { service: 'gh' },
        { confirmed: true, target: 'm1' },
        'domekitchen-linux is signed out',
    ],
    [
        { inputs: { on: 'm1', port: '3000' }, name: 'ports.unshare' },
        yes,
        { port: '3000' },
        { confirmed: true, target: 'm1' },
        'Port 3000 of domekitchen-linux is no longer shared',
    ],
    [
        { inputs: { on: 'm1', plugin: '@spwn/git @spwn/node' }, name: 'plugins.update' },
        yes,
        { machine: 'm1' },
        { target: '@spwn/git @spwn/node', typed: '@spwn/git @spwn/node' },
        'The update of domekitchen-linux ended. Check now shows what moved',
    ],
    [
        { inputs: { label: 'com.example.sync', on: 'm1' }, name: 'automations.remove' },
        typed('com.example.sync'),
        { machine: 'm1' },
        { target: 'com.example.sync', typed: 'com.example.sync' },
        'Removed com.example.sync from domekitchen-linux',
    ],
    [
        { inputs: { on: 'm1', plugin: 'npm' }, name: 'storage.move' },
        typed('npm'),
        { machine: 'm1' },
        { target: 'npm', typed: 'npm' },
        'Moved what npm left on domekitchen-linux',
    ],
    [
        { inputs: { machine: 'm1' }, name: 'servers.enable' },
        typed('m1'),
        {},
        { target: 'm1', typed: 'm1' },
        'domekitchen-linux is a server',
    ],
    [
        { inputs: { device: 'm1' }, name: 'storage.free' },
        yes,
        {},
        { confirmed: true, target: 'm1' },
        'Freed space on domekitchen-linux',
    ],
    [
        { inputs: { device: 'this-mac', folder: '.cache' }, name: 'storage.free' },
        typed('.cache'),
        { folder: '.cache' },
        { confirmed: true, target: 'This Mac', typed: '.cache' },
        'Freed space on Mac mini',
    ],
    [
        { inputs: { extension: 'storage', on: 'm1' }, name: 'extensions.off' },
        yes,
        { extension: 'storage', machine: 'm1' },
        { confirmed: true },
        'Storage is off for domekitchen-linux',
    ],
];

describe('seated', () => {
    test.each(ACTS)(
        '%o is sent once, on its place, with the word of its question',
        async (...row) => {
            // Given - an engine that knows domekitchen-linux
            const [call, answer, input, word, said] = row;
            const { engine, fleet } = told();

            // When - the act is run and the engine answers
            const run = fleet.run({ ...call, shown: { mark: MARK, name: '' } }, answer);
            await Promise.resolve();
            engine.of(call.name)[0]?.tell(line({ answer: {} }));

            // Then - its input, its word, and what became of it by the name of the place
            expect(fleet.built(call.name, call)).toBe(true);
            expect(engine.of(call.name).map((one) => [one.input, one.word])).toStrictEqual([
                [input, { ...word, seen: MARK }],
            ]);
            await expect(run).resolves.toStrictEqual({ kind: 'done', said });
        },
    );

    test.each(ACTS)(
        '%o that changed since its plan is asked again, in one sentence',
        async (...row) => {
            // Given - an engine whose thing is no longer the one the plan was read of
            const [call, answer] = row;
            const { engine, fleet } = told();

            // When - the act is run with the mark of that plan
            const run = fleet.run({ ...call, shown: { mark: MARK, name: '' } }, answer);
            await Promise.resolve();
            engine.of(call.name)[0]?.tell(
                line({
                    failure: { code: 'confirmation.changed', seen: 'b2', when: 'changed' },
                }),
            );

            // Then - nothing was done, and it is to be asked again
            await expect(run).resolves.toStrictEqual({
                again: { changed: true },
                kind: 'refused',
                said: 'It changed since it was shown. Nothing was done.',
            });
        },
    );

    test('a server let go leaves with a plain yes for its place, since no plan is read of it', async () => {
        // Given - the act of its row, said yes to
        const { engine, fleet } = told();
        const run = fleet.run({ inputs: { machine: 'm1' }, name: 'servers.disable' }, yes);
        await Promise.resolve();
        engine.of('servers.disable')[0]?.tell(line({ answer: {} }));

        // Then - the yes names the machine, and the end says what became of it
        expect(engine.of('servers.disable').map((one) => [one.input, one.word])).toStrictEqual([
            [{ 'by-file': 'true' }, { confirmed: true, target: 'm1' }],
        ]);
        await expect(run).resolves.toStrictEqual({
            kind: 'done',
            said: 'domekitchen-linux is no longer kept running',
        });
    });

    test('a yes to an update that showed no plan never leaves as the names of its apps', async () => {
        // Given - an update with no mark, run past the window's own hold
        const { engine, fleet } = told();
        void fleet.run({ inputs: { on: 'm1', plugin: '@spwn/node' }, name: 'plugins.update' }, yes);
        await Promise.resolve();

        // Then - it is the yes it is, which the engine and the door refuse
        expect(engine.of('plugins.update').map((one) => one.word)).toStrictEqual([
            { confirmed: true, target: '@spwn/node' },
        ]);
    });

    test('a share the private network still serves is not said to be over', async () => {
        // Given - an engine that stopped a share the network did not take back
        const { engine, fleet } = told();
        const run = fleet.run({ inputs: { on: 'm1', port: '3000' }, name: 'ports.unshare' }, yes);
        await Promise.resolve();
        engine
            .of('ports.unshare')[0]
            ?.tell(line({ answer: { owed: [{ port: 3000, served: 443, to: 'private' }] } }));

        // Then - it says so
        await expect(run).resolves.toStrictEqual({
            kind: 'done',
            said: 'Port 3000 of domekitchen-linux stays open on the private network for now. Spwn asks again until it closes.',
        });
    });

    test('a place this device does not hold, or a form with no folder named, is never sent', () => {
        // Given - a free of a paired device, of this Mac whole, and of a named folder of a machine
        const { engine, fleet } = told();
        const forms: readonly Call[] = [
            { inputs: { device: 'elsewhere' }, name: 'storage.free' },
            { inputs: { device: 'this-mac' }, name: 'storage.free' },
            { inputs: { device: 'm1', folder: '.cache' }, name: 'storage.free' },
            { inputs: { extension: 'storage' }, name: 'extensions.off' },
        ];

        // Then - none is open
        expect(forms.map((call) => fleet.built(call.name, call))).toStrictEqual([
            false,
            false,
            false,
            false,
        ]);
        expect(engine.of('storage.free')).toStrictEqual([]);
    });
});
