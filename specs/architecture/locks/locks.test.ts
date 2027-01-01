import { buildGuestOf as built, idOf, nextGuestOf as next, pinned } from '@spwn/core';
import { realKernel } from '@spwn/core/engine/system';
import { join } from 'node:path';

import { declared as composed } from '../../../apps/engine/declared.ts';
import { holds, keyed, turned } from '../../../apps/engine/held.ts';
import { steps, turn, vault } from '../../../apps/engine/keys.ts';
import type { Key } from '../../../apps/engine/keys.ts';
import { wholeTurn } from '../../../apps/engine/naming.ts';
import { declaredIn } from '../__setup__/declared/declared.ts';

// value: one row of the resource table: what is written, the keys that cover it, and every call that writes it.
type Resource = {
    readonly covers: readonly string[];
    readonly name: string;
    readonly writers: readonly string[];
};

const root = join(import.meta.dir, '..', '..', '..');

async function resources(): Promise<readonly Resource[]> {
    const text = await Bun.file(join(import.meta.dir, 'resources.txt')).text();
    return text
        .split('\n')
        .filter((line) => line.trim() !== '' && !line.startsWith('#'))
        .map((line) => {
            const [name = '', keys = '', writers = ''] = line.split('|').map((cell) => cell.trim());
            return {
                covers: keys.split(/\s+/u),
                name,
                writers: writers.split(/\s+/u).filter((word) => word !== ''),
            };
        });
}

// value: the images every act of the table is read with: one this build pins, fetched, and one of the Library, built.
// invariant: an image this build pins is never built, so the row of a build guest is no resource of its update.
const samples = [pinned[0] ?? '', 'ubuntu-24.04'];

// value: the guest a row names, of the sample's image: its own, the one it is built in, or its new copy's.
function guestOf(cover: string, image: string): string {
    if (cover === 'next') {
        return next(image);
    }
    return cover === 'build' ? built(image) : image;
}

// value: the input an act is read with for a row: the sample's image, and a make whose id is the row's guest of it.
function sampleOf(row: Resource, image: string): Readonly<Record<string, string>> {
    const named = ['build', 'next'].find((cover) => row.covers.includes(cover)) ?? 'guest';
    const name = guestOf(named, image);
    return { image, machine: name, machinefile: '', name };
}

// value: the engine's lock table, over the core's own names.
const table = holds({ built, idOf, next, pinned });

// invariant: a writer covers a resource when it takes one of the keys the row names: the row's guest of the sample's
// image in any way, or the image store exclusive where the row says `images!`.
function covers(keys: readonly Key[], row: Resource, image: string): boolean {
    return row.covers.some((cover) =>
        keys.some((key) =>
            ['build', 'guest', 'next'].includes(cover)
                ? key.name === `guest:${guestOf(cover, image)}`
                : cover.endsWith('!')
                  ? key.name === cover.slice(0, -1) && !key.shared
                  : key.name === cover,
        ),
    );
}

// value: a line that names dev in every word an act could name a machine by.
const onDev = {
    destination: 'dev:/tmp/a',
    from: 'dev',
    machine: 'dev',
    name: 'dev',
    source: './a',
    to: 'dev',
};

// invariant: an act holds by machine when, of a machine it names, it takes that machine alone and shares the steps.
function byMachine(name: string): boolean {
    const keys = table(name, onDev);
    return (
        keys.some((key) => key.name === 'guest:dev' && !key.shared) &&
        keys.some((key) => key.name === steps && key.shared)
    );
}

// value: every act of the whole program that takes a machine: by `--on`, by a word named so, or by one its help says
// is a machine.
function namesMachine(): readonly string[] {
    const kernel = realKernel(() => {
        throw new Error('a contract is read and nothing is reached');
    });
    return composed(kernel)
        .map((handler) => handler.meta())
        .filter((meta) => meta.acts || meta.confirms || meta.plans)
        .filter((meta) =>
            meta.inputs.some(
                (input) =>
                    input.on ||
                    input.name === 'machine' ||
                    (!input.switch && /\bmachine\b/u.test(input.help)),
            ),
        )
        .map((meta) => meta.name);
}

function narrowed(name: string, image: string): boolean {
    return !table(name, { image, machine: image, machinefile: '', name: image }).some(
        (key) => key.name === turn,
    );
}

// invariant: the lock table's structural promises: every act the program declares has its row, the table names no call
// that is not an act, an act narrowed out of the turn writes only resources of the table, and every other writer of
// each takes a key that covers it.
describe('locks', () => {
    test('every act the contracts declare has a row of the lock table, and the table names no call that is not an act', async () => {
        // Given - every call the contracts declare, and the table's rows
        const declared = await declaredIn(root);
        const acts = declared.filter((call) => call.mark !== 'reads').map((call) => call.name);
        const rows = [...turned, ...keyed];

        // Then - the two lists are one, each name once
        expect({
            rowless: acts.filter((name) => !rows.includes(name)),
            twice: rows.filter((name, at) => rows.indexOf(name) !== at),
            unknown: rows.filter((name) => !acts.includes(name)),
        }).toStrictEqual({ rowless: [], twice: [], unknown: [] });
    });

    test.each(samples)(
        'an act narrowed out of the turn for %s writes resources of the table alone, and every writer of each covers it',
        async (image) => {
            // Given - the resource table, and the acts the table narrows for an update of that image
            const listed = await resources();
            const narrow = [...turned, ...keyed].filter((name) => narrowed(name, image));

            // Then - each narrowed act is a writer of the table, and each writer of its resources takes a covering key
            expect({
                narrow,
                unlisted: narrow.filter(
                    (name) => !listed.some((row) => row.writers.includes(name)),
                ),
                uncovered: listed
                    .filter((row) => !row.covers.includes('build') || !pinned.includes(image))
                    .filter((row) => row.writers.some((name) => narrow.includes(name)))
                    .flatMap((row) =>
                        row.writers
                            .filter(
                                (name) => !covers(table(name, sampleOf(row, image)), row, image),
                            )
                            .map((name) => `${row.name}: ${name}`),
                    ),
            }).toStrictEqual({
                narrow: [
                    'accounts.sign-in',
                    'devices.key',
                    'images.build',
                    'images.update',
                    'operations.cancel',
                    'permissions.tell',
                ],
                uncovered: [],
                unlisted: [],
            });
        },
    );

    test('an act that names a machine holds it alone and shares the steps, or says why it is held otherwise', () => {
        // Given - every act of the program that takes a machine
        const acts = namesMachine();

        // When - each is read from the table, and from the reasons kept for the others
        const whole = acts.filter((name) => !byMachine(name));

        // Then - each held otherwise has its reason, and no reason is kept for another
        expect(whole.toSorted()).toStrictEqual(Object.keys(wholeTurn).toSorted());
        expect(acts).toContain('machines.ssh');
    });

    // invariant: a change of the vault lends the turn while it asks, so its own key is all that keeps two apart.
    test('every change of the vault waits for the one before it, by a key no other holds beside it', () => {
        // Given - every act of the vault
        const acts = keyed.filter((name) => name.startsWith('vault.'));

        // Then - each holds the vault whole
        expect(
            acts.filter((name) =>
                table(name, onDev).some((key) => key.name === vault && !key.shared),
            ),
        ).toStrictEqual(['vault.add', 'vault.grant', 'vault.remove', 'vault.revoke']);
    });

    // invariant: an act that shares no steps lends its turn to nobody, so every other act waits for it to its end. Each is
    // of the engine itself, of This Mac or of every machine, or asks no guest: a new one is a choice, made here.
    test('the acts that keep the turn to their end are these, and no other', () => {
        // Given - every act of the table, each read on one machine and image, then on none

        // Then - what holds the turn and lends none of it is listed
        const kept = [...turned, ...keyed].filter((name) =>
            ['dev', ''].some((image) => {
                const keys = table(name, { ...onDev, image });
                return (
                    keys.some((key) => key.name === turn) &&
                    !keys.some((key) => key.name === steps && key.shared)
                );
            }),
        );
        expect(kept.toSorted()).toStrictEqual([
            'devices.forget',
            'engine.open',
            'engine.quit',
            'engine.restart',
            'engine.uninstall',
            'engine.use',
            'library.change',
            'library.copy',
            'library.new',
            'machines.rebuild',
            'machines.wake',
            'memory.reset',
            'preferences.edit',
            'rules.disable',
            'rules.enable',
            'setup.init',
            'sources.add',
            'sources.open',
            'sources.remove',
            'sources.update',
            'upkeep.set',
        ]);
    });

    // invariant: a make derives `<id>-2` and on when its id is held, so no pinned image may be named as such an id, or a
    // make could take a guest's name a fetch holds under a key it never names.
    test('no image this build pins is named as an id a clash derives', () => {
        // Given - the images this build pins

        // Then - none ends as a clash's number does
        expect(pinned.filter((name) => /-\d+$/u.test(name) || name === '')).toStrictEqual([]);
    });
});
