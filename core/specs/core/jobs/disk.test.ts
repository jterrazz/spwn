import { storage } from '@spwn/extensions/storage';
import { settled } from '@spwn/test/double';

import type { Besides } from '../../../core.ts';
import { spoken } from '../../../engine/specs/extensiontest/__setup__/spoken.ts';
import { background, withCancel, withMaintenance } from '../../../kernel/confirmation/context.ts';
import { ask } from '../__setup__/ask.ts';
import { kept } from '../__setup__/kept.ts';
import { debian, imaged } from '../__setup__/library.ts';
import { fleet, released } from '../__setup__/machines.ts';
import type { Fleet } from '../__setup__/machines.ts';
import { devAndLab } from '../__setup__/steps.ts';
import type { Guests } from '../__setup__/tart.ts';
import { journal, watched } from './__setup__/watched.ts';

// value: the two reads of a disk a window keeps open, each with its input.
const wanted: readonly (readonly [string, Readonly<Record<string, string>>])[] = [
    ['images.list', {}],
    ['storage.show', { machine: 'dev' }],
];

// value: a watch of both, and the names of those told since they were last asked.
async function open(on: Fleet) {
    const watches = await Promise.all(
        wanted.map(async ([call, input]) => ({ call, watch: await watched(on, call, input) })),
    );
    return {
        left: async () => {
            await Promise.all(
                watches.map(async ({ watch }) => {
                    await watch.left();
                }),
            );
        },
        since: async (): Promise<readonly string[]> => {
            const told = await Promise.all(
                watches.map(async ({ call, watch }) => [call, await watch.since()] as const),
            );
            return told.filter(([, count]) => count > 0).map(([call]) => call);
        },
    };
}

// value: what a command that did its work prints.
const said = (output: string) => ({ errors: '', exit: 0, output });

// value: the file of the Library a machine follows.
const followed = '@studio/dev';

// value: dev and lab beside the image `ubuntu-24.04`, built here, and what a hand changes behind the engine: that image
// deleted, and the disk of dev fuller.
async function disked(more: Besides, mac = false) {
    let used = 40_000;
    const debianOf = debian([]);
    const answers: Guests['answers'] = (name, asked, input) => {
        // value: the command itself, past the shell a Mac's engine finds it by.
        const command =
            asked[2]?.startsWith('PATH=') === true ? spoken(asked.slice(3)).argv : asked;
        if (command[0] === 'df') {
            const sizes = `100000 ${String(used)} ${String(100_000 - used)}`;
            return said(
                `Filesystem 1024-blocks Used Available Capacity Mounted on\n/dev/vda1 ${sizes} 40% /\n`,
            );
        }
        return command.join(' ') === 'printenv HOME'
            ? said('/home/me\n')
            : debianOf.answers?.(name, command, input);
    };
    const raw = new TextEncoder().encode('kind: machinefile\n');
    const { on } = await kept(100, {
        besides: (...given) => {
            const beside = imaged(...given);
            return {
                ...beside,
                ...more,
                library: async (context, name) =>
                    name === followed
                        ? ([raw, true, 'a'.repeat(40)] as const)
                        : ((await beside.library?.(context, name)) ?? [raw, false]),
            };
        },
        extensions: [storage()],
        guests: { answers },
        mac,
        laid: [...devAndLab, { name: 'ubuntu', recorded: false, running: false, whole: true }],
    });
    await ask(on, 'images', 'update', 'ubuntu-24.04');
    return {
        changes: () => {
            const list = on.double.run({ argv: ['tart', 'list', '--quiet'] }).stdout;
            const image = list.split('\n').find((name) => name.includes('24'));
            on.double.run({ argv: ['tart', 'delete', image ?? ''] });
            used = 70_000;
        },
        on,
    };
}

// value: a beat of the engine at a time of December 2026, and what the watch was told by it.
async function beaten(
    on: Fleet,
    watch: Awaited<ReturnType<typeof open>> | undefined,
    time: string,
): Promise<readonly string[]> {
    const context = withMaintenance(background(), () => () => undefined);
    await on.core.beats.tick(context, new Date(`2026-12-${time}`).getTime(), () => undefined);
    return (await watch?.since()) ?? [];
}

afterEach(settled);

describe('disk', () => {
    afterEach(released);

    // invariant: work the engine does by itself reaches whoever watches at once, as an act they asked does, and a beat
    // that found nothing to do reaches nobody. What changed by hand is no act, so nothing but that work can tell it here.
    test('the rule that deletes old images reaches an open watch of the images and of the disk the night it runs', async () => {
        // Given - that rule on and a first beat, both reads watched, then an image deleted by hand and a disk that fills
        const { changes, on } = await disked({ journal: journal() }, true);
        await ask(on, 'rules', 'enable', 'images', '--yes');
        await beaten(on, undefined, '27T02:58');
        const watch = await open(on);
        changes();

        // When - a beat comes before the night of a Sunday, one at its hour, and one after it
        const told = [
            await beaten(on, watch, '27T02:59'),
            await beaten(on, watch, '27T03:00'),
            await beaten(on, watch, '27T03:01'),
        ];
        await watch.left();

        // Then - the beat that ran the rule told both, and no other told a thing
        expect(told).toStrictEqual([[], ['images.list', 'storage.show'], []]);
    });

    test('the night of a followed Machinefile reaches an open watch of the images and of the disk', async () => {
        // Given - dev, which follows a file by night and had its first beats, both reads watched, then the same changes
        const { changes, on } = await disked({});
        await ask(on, 'machinefile', 'follow', '--on', 'dev', followed, '--nightly', '03:00');
        await beaten(on, undefined, '26T12:00');
        await beaten(on, undefined, '26T12:01');
        const watch = await open(on);
        changes();

        // When - a beat comes in the day, one at that hour, and one after it
        const told = [
            await beaten(on, watch, '26T12:02'),
            await beaten(on, watch, '27T03:00'),
            await beaten(on, watch, '27T03:01'),
        ];
        await watch.left();

        // Then - the night told both, and no other beat told a thing
        expect(told).toStrictEqual([[], ['images.list', 'storage.show'], []]);
    });

    // invariant: a fetch lasts minutes, so whoever watches the images is told that it runs, not only that it ended.
    test('an image on its way is said to be fetched on an open watch while it is, and no longer once it stopped', async () => {
        // Given - an image of the Library whose build holds at the first command of its guest, and the images watched
        const on = await fleet([{ name: 'ubuntu', recorded: false, running: false, whole: true }], {
            besides: imaged,
            guests: { ...debian([]), holds: (_name, [program]) => program === 'sudo' },
        });
        const watch = await watched(on, 'images.list');
        const state = (): string | undefined =>
            /"name":"ubuntu-24.04".*?"state":"(?<state>[a-z]+)"/u.exec(watch.last())?.groups?.state;

        // When - its fetch is asked, holds, and is given up
        const before = state();
        const [context, cancel] = withCancel(background());
        const update = on.calls.find((one) => one.meta().name === 'images.update');
        const fetched = Promise.allSettled([update?.invoke(context, '{"image":"ubuntu-24.04"}')]);
        await watch.since();
        const during = state();
        cancel();
        await fetched;
        await watch.since();
        const after = state();
        await watch.left();

        // Then - absent, fetching while it held, and absent again
        expect([before, during, after]).toStrictEqual(['absent', 'fetching', 'absent']);
    });
});
