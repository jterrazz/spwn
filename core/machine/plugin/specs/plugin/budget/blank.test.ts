import { background } from '../../../../../kernel/confirmation/context.ts';
import type { InstalledIf } from '../../../../../plugin/manifest.ts';
import { blank } from '../../../internal/application/blank.ts';
import { foreseeHeld, probing } from '../../../internal/application/foreseeing.ts';
import { installedOn } from '../../../internal/application/held.ts';
import { readsOf } from '../../../internal/application/reads.ts';
import { systemOf } from '../../../internal/application/system.ts';

const linux = {
    arch: 'arm64',
    distro: 'ubuntu',
    like: ['debian'],
    role: 'guest',
    system: 'linux',
    version: '24.04',
} as const;

const UNTIMED = undefined;

const signs: readonly InstalledIf[] = [
    { path: ['~/here'] },
    { path: ['/System/Library/Fonts'] },
    { command: 'git' },
];

describe('blank', () => {
    // invariant: a preview is planned on a guest that answers from a closed table, so every probe a plan groups is one
    // the table holds: this fails here, by the probe, before a preview says it could not read it.
    test('every sign a plan asks in one run is answered as not there, and none is left unanswered', async () => {
        // Given - a guest that does not exist, and a plugin of each sign
        const { machine, unanswered } = blank(linux);
        const reads = readsOf(background(), machine);
        await foreseeHeld(background(), reads, {
            library: {
                pack: async () => await Promise.resolve([]),
                plugin: async (_context, name) =>
                    await Promise.resolve([
                        {
                            app: { 'installed-if': signs[Number(name)] ?? {} },
                            internal: false,
                            summary: 'One.',
                        } as const,
                        true,
                        '',
                        '',
                    ]),
                plugins: async () => await Promise.resolve([]),
            },
            system: { families: ['debian', 'linux'], os: 'linux', ways: ['apt'] },
            wanted: signs.map((_, at) => String(at)),
        });

        // When - each sign is asked of what was foreseen
        const seen: boolean[] = [];
        for (const sign of signs) {
            seen.push(await installedOn(background(), sign, reads.machine));
        }

        // Then - none is there, and the guest was asked nothing it does not know
        expect([seen, unanswered()]).toStrictEqual([[false, false, false], []]);
    });

    // invariant: the account of a Mac stands in the words of a step under a name that is no account's, and is said as
    // unanswered, so a preview that holds one is read whole and is never one that can be covered.
    test('the account of a Mac is shown by a stand-in, and left unanswered', async () => {
        // Given - a Mac that does not exist
        const { machine, unanswered } = blank({ ...linux, distro: '', like: [], system: 'macos' });

        // When - it is asked which account it runs as
        const ran = await machine.run(background(), '/usr/bin/id', '-un');

        // Then - a stand-in answers, and the question is said as one only the machine answers
        expect([ran, unanswered().map((one) => one.kind)]).toStrictEqual([
            { exit: 0, output: 'named-by-the-machine\n' },
            ['command'],
        ]);
    });

    // invariant: a Mac not made yet has no Homebrew, and says so in the words a real one does: read as a Homebrew that
    // cannot run, it refused every preview of a Mac.
    test('a Mac that does not exist is read as one with no Homebrew, and nothing is left unanswered', async () => {
        // Given - a Mac that does not exist
        const { machine, unanswered } = blank({ ...linux, distro: '', like: [], system: 'macos' });

        // When - its managers are read
        const system = await systemOf(background(), machine, UNTIMED);

        // Then - it has none, and every question was one it knows
        expect([system.ways, unanswered()]).toStrictEqual([[], []]);
    });

    test('a grouped probe of a kind the blank guest was not taught is left unanswered, never guessed', async () => {
        // Given - the run of a plan's probes, one of them of another kind
        const { machine, unanswered } = blank(linux);

        // When - it is asked
        const ran = await machine.run(
            background(),
            '/bin/sh',
            '-c',
            probing,
            'sh',
            'path',
            '/opt/tool',
            'socket',
            '/run/tool',
        );

        // Then - it is no answer, and it is said as a command only the guest answers
        expect([ran.exit, unanswered().map((one) => one.kind)]).toStrictEqual([127, ['command']]);
    });
});
