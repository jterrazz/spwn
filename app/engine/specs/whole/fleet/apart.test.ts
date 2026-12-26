import { existsSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

import { homed, soon, unmade } from '../__setup__/homes.ts';
import type { Place } from '../__setup__/homes.ts';
import { call, gated } from '../__setup__/life.ts';
import { watched } from '../__setup__/watched.ts';
import { openedOver, started } from './__setup__/fleet.ts';

type Proof = { readonly folder: string; readonly place: Place };

afterAll(async () => {
    await unmade();
});

// value: an engine of the proof: `other` runs, and `long` too, unless its start is the long act.
async function opening(act: string): Promise<Proof> {
    const folder = homed();
    const { place } = await openedOver('linux', (source) => gated(source, folder));
    await started(place, 'other');
    await started(place, 'long');
    if (act === 'start') {
        await call(place, line('machines.stop', { machine: 'long' }));
    }
    return { folder, place };
}

function line(name: string, input: Readonly<Record<string, readonly string[] | string>>): string {
    return JSON.stringify({ call: name, confirmed: true, input });
}

// value: the long acts, each by the guest its gate holds.
const long: readonly (readonly [string, string, string])[] = [
    ['start', 'long', line('machines.start', { name: 'long' })],
    ['restart', 'long', line('machines.restart', { machine: 'long' })],
    ['stop', 'long', line('machines.stop', { machine: 'long' })],
    ['create', 'new', line('machines.create', { image: 'base', name: 'new' })],
    ['image update', 'fetch', line('images.update', { image: 'macos' })],
    ['image build', 'fetch', line('images.build', { machinefile: '@spwn/ubuntu-24.04' })],
];

// value: what a person does in the other machine, side by side, then its stop and its start, one after the other.
const other = { machine: 'other' };
const during: readonly string[] = [
    line('machines.list', {}),
    line('machines.logs', other),
    line('machines.exec', { ...other, command: ['true'] }),
    line('machines.ssh', other),
];
// value: what an emulated guest cannot serve to its end, so only that it is not kept waiting is proved.
const reached: readonly string[] = [
    line('ports.list', other),
    line('machines.cp', { destination: 'other:/tmp/', source: import.meta.path }),
];
const after: readonly string[] = [
    line('machines.stop', other),
    line('machines.start', { name: 'other' }),
];

// value: how a call ended within ten seconds: `answered`, what it was refused with, or `waited`.
async function ended(place: Place, words: string): Promise<string> {
    const said = await Promise.race([call(place, words), Bun.sleep(10_000).then(() => undefined)]);
    if (said === undefined) {
        return 'waited';
    }
    return said.startsWith('{"answer"') ? 'answered' : said;
}

describe('apart', () => {
    // invariant: a person working in one machine never waits for a long act of another one, or of an image.
    test.each(long)(
        'nothing done in another machine waits for a %s in progress',
        async (act, guest, words) => {
            // Given - a running machine, and a long act held on purpose in the middle of what it runs
            const { folder, place } = await opening(act);
            const gate = join(folder, guest);
            writeFileSync(gate, '');
            const asked = call(place, words);
            const held = await soon(() => existsSync(`${gate}.reached`));

            // When - the other machine is read, watched, worked in, stopped and started before the long act goes on
            const watch = await watched(place, ['{"call":"machines.list"}']);
            const worked = await Promise.all(during.map(async (one) => await ended(place, one)));
            const tried = await Promise.all(reached.map(async (one) => await ended(place, one)));
            const moved: string[] = [];
            for (const one of after) {
                moved.push(await ended(place, one));
            }
            const told = await soon(() =>
                watch.messages.some(({ text }) => text.includes('other')),
            );
            watch.left();
            const still = existsSync(gate);
            rmSync(gate, { force: true });
            rmSync(`${gate}.reached`, { force: true });
            await asked;

            // Then - each was answered while the act was held, its ports and a copy never kept waiting
            expect([held, still, told]).toStrictEqual([true, true, true]);
            expect([...worked, ...moved]).toStrictEqual(
                [...during, ...after].map(() => 'answered'),
            );
            expect(
                tried.filter((said) => said === 'waited' || said.includes('engine.busy')),
            ).toStrictEqual([]);
        },
        90_000,
    );
});
