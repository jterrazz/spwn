import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

import { endedWithin, homed, told, unmade } from '../__setup__/homes.ts';
import { dataOf, openedOver, started } from './__setup__/fleet.ts';

afterAll(async () => {
    await unmade();
});

async function validatePaths(): Promise<void> {
    // Given - two valid machine files in a folder with spaces
    const { engine, place } = await openedOver('linux');
    await started(place);
    const cwd = join(homed(), 'My Project');
    mkdirSync(cwd);
    const files = ['./Machinefile', './second file.yaml'];
    for (const file of files) {
        writeFileSync(join(cwd, file), 'update-at: "03:30"\n');
    }
    const ask = (verb: string, paths: readonly string[]) =>
        told(place.home, ['machinefile', verb, '--on', 'dev', ...paths, '--json'], {}, { cwd });

    // When - plan each file separately and validate both together
    const plans = files.map((file) => ask('plan', [file]));
    const checked = ask('validate', files);
    await engine.stdin.end();
    const ended = await endedWithin(engine);
    const paths = plans.map((plan) => dataOf(plan.stdout, 'file'));

    // Then - validation returns both absolute paths in the same order as the separate plans
    expect([ended, plans.map((plan) => plan.exit), paths]).toStrictEqual([
        0,
        [0, 0],
        files.map((file) => join(cwd, file)),
    ]);
    expect([checked.exit, dataOf(checked.stdout, 'files')]).toStrictEqual([
        0,
        paths.map((file) => ({
            file,
            notices: [
                '`update-at` does nothing now, so you can delete it: a machine changes only when you apply its file',
            ],
            refused: [],
        })),
    ]);
}

describe('paths', () => {
    test(
        'validate keeps the two paths plan reads from a working directory with spaces',
        validatePaths,
        60_000,
    );
});
