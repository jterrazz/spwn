import { writeFileSync } from 'node:fs';
import { join } from 'node:path';

import { endedWithin, homed, unmade } from '../__setup__/homes.ts';
import type { Place } from '../__setup__/homes.ts';
import { dataOf, digestOf, openedOver, outcome, reopened, said } from './__setup__/fleet.ts';

afterAll(async () => {
    await unmade();
});

// value: whether the plan of dev is covered by a preview, and each difference said.
function covered(place: Place, digest: string): readonly [unknown, unknown] {
    const ran = said(place, [
        'machinefile',
        'covered',
        digest,
        '--on',
        'dev',
        '--press',
        'mine',
        '--json',
    ]);
    if (ran.exit !== 0) {
        throw new Error(ran.stderr);
    }
    return [dataOf(ran.stdout, 'covered'), dataOf(ran.stdout, 'differences')];
}

describe('preview', () => {
    // invariant: what a preview showed is held to the machine its create made by the one engine that did both: started
    // again, the engine knows neither, and reading the same preview again ties it to nothing.
    test('a machine created with a preview is covered by it, and by no engine started again, the preview read again included', async () => {
        // Given - the program on a fresh home, and a file of the owner that names a plugin of the store
        const { engine, place } = await openedOver('linux');
        const file = join(homed(), 'dev.yaml');
        writeFileSync(file, "image: base\nplugins: ['@spwn/git', '@spwn/ripgrep']\n");
        const read = (...more: readonly string[]) =>
            said(place, ['machinefile', 'preview', file, ...more]);

        // When - it is previewed in both forms, then the machine made with the preview and its plan held to it
        const previewed = read('--json');
        const digest = digestOf(previewed.stdout);
        const shown = read();
        const made = said(place, [
            'machines',
            'create',
            'dev',
            '--from',
            file,
            '--preview',
            digest,
            '--press',
            'mine',
        ]);
        const started = said(place, ['machines', 'start', 'dev']);
        const before = covered(place, digest);
        await engine.stdin.end();
        const ended = await endedWithin(engine);
        const again = await reopened(place);
        said(place, ['machines', 'start', 'dev']);
        const after = covered(place, digest);
        const reread = digestOf(read('--json').stdout);
        const replayed = covered(place, digest);
        await again.stdin.end();
        const closed = await endedWithin(again);

        // Then - the first engine covers it, and the second never does
        expect([previewed, shown, made, started].map(outcome)).toStrictEqual(
            Array.from({ length: 4 }, () => [0, '']),
        );
        expect(before).toStrictEqual([true, []]);
        const stranger =
            'dev is not a machine this engine just created with a preview and left as it was made';
        expect([after, reread, replayed]).toStrictEqual([
            [
                false,
                ['this engine showed no preview of that digest: read the preview again', stranger],
            ],
            digest,
            [false, [stranger]],
        ]);
        expect([ended, closed]).toStrictEqual([0, 0]);
    }, 240_000);
});
