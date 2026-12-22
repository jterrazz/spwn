import { describe, expect, test } from 'vitest';

import { isUnserved } from '../../../../../application/fleet/read.ts';
import { engineFleet } from '../fleet.ts';
import { clock, heard, holding, last, line, valueOf } from './bench.ts';

const NEEDS = {
    counts: [],
    needs: [
        {
            check: 'agent',
            cleared: false,
            fix: { arguments: { name: 'tmp-desktop1-build' }, call: 'machines.restart' },
            from: 'mini',
            id: 'n1',
            machine: 'tmp-desktop1-build',
            repair: 'restart it',
            says: 'stopped answering',
            tone: 'bad',
            unread: false,
        },
        {
            check: 'updates',
            cleared: false,
            from: 'mini',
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
            from: 'mini',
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
    test('bad is now and warn is soon; a fix is a confirmed act that carries the id of its need, a repair in words a place', () => {
        // Given - an engine with two needs and one cleared
        const engine = holding();
        const time = clock();
        const reads = heard(engineFleet({ timer: time, transport: engine.transport }).needs);

        // When - it answers, then a long time passes
        engine.of('needs.list')[0]?.tell(line({ answer: NEEDS }));
        time.pass(600_000);

        // Then - two needs in their bands, asked once with no input
        expect(valueOf(last(reads))).toStrictEqual([
            {
                band: 'now',
                id: 'n1',
                machine: 'tmp-desktop1-build',
                resolution: {
                    call: {
                        inputs: { name: 'tmp-desktop1-build', need: 'n1' },
                        name: 'machines.restart',
                    },
                    kind: 'act',
                    verb: 'Restart…',
                },
                sentence: 'restart it',
                text: 'stopped answering',
            },
            {
                band: 'will',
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

    test('a need in a tone no engine says makes the needs unread, never a band guessed', () => {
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
            .of('machines.watch')[0]
            ?.tell(line({ each: { machines: [{ id: 'dev', name: 'dev', state: 'running' }] } }));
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
        expect(isUnserved(extension?.levels)).toBe(true);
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
