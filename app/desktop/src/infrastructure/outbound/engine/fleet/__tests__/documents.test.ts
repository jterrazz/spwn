import { describe, expect, test } from 'vitest';

import { isUnserved } from '../../../../../application/fleet/read.ts';
import { operationOf } from '../documents.ts';
import { engineFleet } from '../fleet.ts';
import { clock, heard, holding, last, line, valueOf } from './bench.ts';

const NEEDS = {
    counts: [],
    needs: [
        {
            check: 'agent',
            cleared: false,
            fix: { arguments: { name: 'tmp-desktop7-build' }, call: 'machines.restart' },
            from: 'This Mac',
            id: 'n1',
            machine: 'tmp-desktop7-build',
            repair: 'restart it',
            says: 'stopped answering',
            tone: 'bad',
            unread: false,
        },
        {
            check: 'updates',
            cleared: false,
            from: 'This Mac',
            id: 'n2',
            machine: 'macbook-pro',
            repair: 'In System Settings › General › Software Update',
            says: 'macOS 26.2 waits to be installed',
            tone: 'warn',
            unread: false,
        },
        {
            check: 'x',
            cleared: true,
            from: 'This Mac',
            id: 'n3',
            machine: 'dev',
            repair: 'r',
            says: 's',
            tone: 'bad',
            unread: false,
        },
    ],
};

describe('documents', () => {
    test('a step that waits for another act says that act in words', () => {
        // Given - an operation the engine feeds, whose step names the call it waits for
        const { label, steps } = operationOf({
            by: 'window',
            call: 'machines.start',
            cancellable: true,
            id: 'one',
            label: 'machines.start web',
            started: 0,
            state: 'running',
            steps: [{ name: 'wait for another act: Stopping web', state: 'running' }],
            target: { kind: 'machine', name: 'web' },
        });

        // Then - neither says the name of a call
        expect([label, steps[0]?.name]).toStrictEqual([
            'Starting web',
            'Waiting for another act: Stopping web',
        ]);
    });

    test.each([
        ['image', ''],
        ['machine', 'web'],
    ] as const)('an act on the %s web holds the row %o', (kind, target) => {
        // Given - an image named like a machine
        const told = {
            by: 'window',
            call: 'images.update',
            cancellable: true,
            id: 'one',
            label: 'images.update web',
            started: 0,
            state: 'running',
            steps: [],
            target: { kind, name: 'web' },
        } as const;

        // Then - an act on it is on no machine
        expect(operationOf(told).target).toBe(target);
    });

    test('a sign-in that waits at its page says the page and never its code', () => {
        // Given - a sign-in the engine feeds, whose step shows a page and a code
        const shown = { address: 'https://github.com/login/device', code: 'WDJB-MJHT' };
        const told = {
            by: 'window',
            call: 'accounts.sign-in',
            cancellable: true,
            id: 'one',
            label: 'accounts.sign-in dev',
            started: 0,
            state: 'running',
            steps: [{ name: 'wait', shown, state: 'running' }],
            target: { kind: 'machine', name: 'dev' },
        } as const;

        // Then - it waits while its step runs, and no more once it is done
        const { address } = shown;
        expect(operationOf(told).shown).toStrictEqual({ address });
        const done = { ...told, steps: [{ name: 'wait', shown, state: 'done' } as const] };
        expect(operationOf(done)).not.toHaveProperty('shown');
    });

    test('bad and warn both need the owner, in the order of the engine; a fix is a confirmed act that carries the id of its need, a repair in words a place', () => {
        // Given - an engine with two needs and one cleared
        const engine = holding();
        const time = clock();
        const reads = heard(engineFleet({ timer: time, transport: engine.transport }).needs);

        // When - it answers, then a long time passes
        engine.of('needs.list')[0]?.tell(line({ answer: NEEDS }));
        time.pass(600_000);

        // Then - two needs, asked once with no input
        expect(valueOf(last(reads))).toStrictEqual([
            {
                id: 'n1',
                machine: 'tmp-desktop7-build',
                resolution: {
                    call: {
                        inputs: { name: 'tmp-desktop7-build', need: 'n1' },
                        name: 'machines.restart',
                    },
                    kind: 'act',
                    verb: 'Restart…',
                },
                sentence: 'restart it',
                text: 'stopped answering',
            },
            {
                id: 'n2',
                machine: 'macbook-pro',
                resolution: {
                    kind: 'place',
                    where: 'In System Settings › General › Software Update',
                },
                sentence: 'In System Settings › General › Software Update',
                text: 'macOS 26.2 waits to be installed',
            },
        ]);
        expect(engine.of('needs.list').map(({ input, word }) => [input, word])).toStrictEqual([
            [{}, {}],
        ]);
    });

    test('a need another Mac reported keeps that Mac and never an act, though a machine here has its name', () => {
        // Given - the need of a machine here, the same of another Mac's machine of that name, and one of that Mac itself
        const [here] = NEEDS.needs;
        const there = { ...here, from: 'studio', id: 'there' };
        const engine = holding();
        const reads = heard(engineFleet({ timer: clock(), transport: engine.transport }).needs);

        // When - the engine answers them
        engine.of('needs.list')[0]?.tell(
            line({
                answer: { counts: [], needs: [here, there, { ...there, machine: 'studio' }] },
            }),
        );

        // Then - an act on this Mac's own alone, and no machine of here in the others
        const place = { kind: 'place', where: 'restart it' };
        expect(
            valueOf(last(reads)).map(({ from, machine, resolution }) => [
                from,
                machine,
                resolution.kind === 'act' ? resolution.call.name : resolution,
            ]),
        ).toStrictEqual([
            [undefined, 'tmp-desktop7-build', 'machines.restart'],
            [{ mac: 'studio', machine: 'tmp-desktop7-build' }, undefined, place],
            [{ mac: 'studio' }, undefined, place],
        ]);
    });

    test('a need in a tone no engine says makes the needs unread, never guessed', () => {
        // Given - an engine that answers a tone of its own
        const engine = holding();
        const reads = heard(engineFleet({ timer: clock(), transport: engine.transport }).needs);

        // When - it answers
        engine
            .of('needs.list')[0]
            ?.tell(line({ answer: { counts: [], needs: [{ ...NEEDS.needs[0], tone: 'loud' }] } }));

        // Then - unread
        expect(last(reads)?.kind).toBe('unread');
    });

    test("library.list: each file of each source an entry, the fixture's inventions unserved", () => {
        // Given - an engine with a Library
        const engine = holding();
        const reads = heard(engineFleet({ timer: clock(), transport: engine.transport }).library);

        // When - it answers its tree
        engine.of('library.list')[0]?.tell(
            line({
                answer: {
                    sources: [
                        {
                            kinds: [
                                {
                                    files: [
                                        {
                                            name: '@spwn/software-developer',
                                            summary: 'Clones, builds, tests.',
                                        },
                                    ],
                                    kind: 'machinefile',
                                },
                            ],
                            source: 'spwn',
                        },
                    ],
                },
            }),
        );

        // Then - one entry
        const [entry] = valueOf(last(reads));
        expect([entry?.id, entry?.name, entry?.sentence, entry?.source, entry?.kind]).toStrictEqual(
            [
                '@spwn/software-developer',
                '@spwn/software-developer',
                'Clones, builds, tests.',
                'spwn',
                'machinefile',
            ],
        );
        expect([entry?.tags, entry?.proof, entry?.memory].every(isUnserved)).toBe(true);
    });

    test('machinefile.list: asked once per open tab, on its machine; its checks unserved', () => {
        // Given - an engine
        const engine = holding();
        const time = clock();
        const fleet = engineFleet({ timer: time, transport: engine.transport });
        heard(fleet.devices);
        engine
            .of('machines.list')[0]
            ?.tell(line({ answer: { machines: [{ id: 'dev', name: 'dev', state: 'running' }] } }));
        const reads = heard(fleet.machinefile('dev'));

        // When - it answers, and time passes
        engine.of('machinefile.list')[0]?.tell(
            line({
                answer: {
                    files: [{ file: 'webdev.yaml', matches: false, source: 'project' }],
                    machine: 'dev',
                },
            }),
        );
        time.pass(600_000);

        // Then - the file and its verdict, asked once on dev
        const file = valueOf(last(reads));
        expect([file.machine, file.file, file.source, file.matches]).toStrictEqual([
            'dev',
            'webdev.yaml',
            'project',
            false,
        ]);
        expect(isUnserved(file.checks)).toBe(true);
        expect(engine.of('machinefile.list').map(({ input }) => input)).toStrictEqual([
            { machine: 'dev' },
        ]);
    });

    test('a need whose check could not be read at all carries it, and one read does not', () => {
        // Given - an engine that answers an unread need and a read one
        const engine = holding();
        const reads = heard(engineFleet({ timer: clock(), transport: engine.transport }).needs);

        // When - it answers
        engine.of('needs.list')[0]?.tell(
            line({
                answer: {
                    counts: [],
                    needs: [{ ...NEEDS.needs[1], unread: true }, NEEDS.needs[1]],
                },
            }),
        );

        // Then - only the first says unread
        expect(valueOf(last(reads)).map((one) => one.unread)).toStrictEqual([true, undefined]);
    });

    test('extensions.list: each extension by its name and summary, its levels unserved', () => {
        // Given - an engine
        const engine = holding();
        const reads = heard(
            engineFleet({ timer: clock(), transport: engine.transport }).extensions,
        );

        // When - it answers one extension
        engine.of('extensions.list')[0]?.tell(
            line({
                answer: {
                    extensions: [
                        {
                            calls: [],
                            checks: [],
                            grants: [],
                            histories: [],
                            jobs: [],
                            keys: [],
                            kinds: [],
                            name: 'storage',
                            pages: [
                                {
                                    call: 'storage.page',
                                    icon: 'disk',
                                    id: 'storage',
                                    order: 1,
                                    pattern: 'machine/*/storage',
                                    title: 'Storage',
                                },
                            ],
                            status: 'living',
                            summary: 'Disks.',
                        },
                    ],
                },
            }),
        );

        // Then - the extension
        const [extension] = valueOf(last(reads));
        expect([
            extension?.id,
            extension?.name,
            extension?.icon,
            extension?.summary,
            extension?.tab,
        ]).toStrictEqual(['storage', 'Storage', 'disk', 'Disks.', true]);
        expect(isUnserved(extension?.deviceOnly)).toBe(true);
    });

    test('a machine the engine finds overloaded is told so by its check, and not when the check went unread', () => {
        // Given - the need of an overload, read then unread
        const engine = holding();
        const reads = heard(engineFleet({ timer: clock(), transport: engine.transport }).needs);
        const need = { ...NEEDS.needs[1], check: 'overloaded' };

        // When - the engine answers both
        engine
            .of('needs.list')[0]
            ?.tell(line({ answer: { counts: [], needs: [need, { ...need, unread: true }] } }));

        // Then - only the finding is an overload
        expect(valueOf(last(reads)).map((one) => one.overloaded === true)).toStrictEqual([
            true,
            false,
        ]);
    });
});
