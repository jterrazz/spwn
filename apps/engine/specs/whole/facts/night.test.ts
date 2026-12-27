import { copyFileSync, readdirSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';

import { soon, told, unmade } from '../__setup__/homes.ts';
import type { Place } from '../__setup__/homes.ts';
import { watched } from '../__setup__/watched.ts';
import { machine } from './__setup__/machine.ts';

afterAll(async () => {
    await unmade();
});

// value: a plugin of the Library copied by hand under another name.
function copied(place: Place, from: string, to: string): void {
    const found = readdirSync(place.home, { encoding: 'utf8', recursive: true }).find((path) =>
        path.endsWith(`plugins/${from}.yaml`),
    );
    const at = join(place.home, found ?? from);
    copyFileSync(at, join(dirname(at), `${to}.yaml`));
}

describe('night', () => {
    // invariant: nobody asks what a night does, and it reaches whoever watches as an act does. The first beat after a
    // machine follows a file by night notes the night already passed, so the proof waits for none; a watch of the
    // Library reads by itself after thirty seconds, long after this one is heard.
    test('the night of a followed Machinefile has an open watch of the Library read it again at once', async () => {
        // Given - dev, which follows a file by night, a watch of the Library, and a plugin then copied by hand
        const { left, place } = await machine();
        const file = join(place.home, 'dev.yaml');
        writeFileSync(file, 'settings:\n  timezone: utc\n', { mode: 0o600 });
        const adds = { PATH: '/usr/bin:/bin', SPWN_MACHINES_HYPERVISOR: 'tart' };
        const ask = (...args: string[]): null | number => told(place.home, args, adds).exit;
        const asked = [
            ask('library', 'new', 'plugin', 'mine'),
            ask('machinefile', 'follow', file, '--on', 'dev', '--nightly', '03:00'),
        ];
        const watch = await watched(place, ['{"call":"library.list"}']);
        const says = (name: string): boolean =>
            watch.messages.some(({ text }) => text.includes(name));
        const first = await soon(() => says('mine'));
        copied(place, 'mine', 'byhand');
        await Bun.sleep(1000);
        const alone = says('byhand');

        // When - the clock of the engine beats
        ask('engine', 'beat', 'dev');
        const heard = await soon(() => says('byhand'));
        watch.left();
        await left();

        // Then - the copy by hand was told by the beat, and not before
        expect([asked, first, alone, heard]).toStrictEqual([[0, 0], true, false, true]);
    }, 60_000);
});
