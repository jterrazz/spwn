import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

import { endedWithin, homed, told, unmade } from '../__setup__/homes.ts';
import { call } from '../__setup__/life.ts';
import { dataOf, openedOver, started } from './__setup__/fleet.ts';

afterAll(async () => {
    await unmade();
});

async function validatePaths(): Promise<void> {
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
    const plans = files.map((file) => ask('plan', [file]));
    const checked = ask('validate', files);
    const legacy = ['first.yaml', 'last.yaml'].map((file) => join(place.home, file));
    for (const file of legacy) {
        writeFileSync(file, 'update-at: "03:30"\n');
    }
    const answer = await call(
        place,
        JSON.stringify({
            call: 'machinefile.validate',
            input: { machine: 'dev', machinefile: legacy.join(' ') },
        }),
    );
    await engine.stdin.end();
    const ended = await endedWithin(engine);
    const paths = plans.map((plan) => dataOf(plan.stdout, 'file'));
    expect([ended, plans.map((plan) => plan.exit), paths]).toStrictEqual([
        0,
        [0, 0],
        files.map((file) => join(cwd, file)),
    ]);
    expect([checked.exit, dataOf(checked.stdout, 'files')]).toStrictEqual([
        0,
        paths.map((file) => ({ file, refused: [] })),
    ]);
    expect(JSON.parse(answer)).toStrictEqual({
        answer: { valid: true, files: legacy.map((file) => ({ file, refused: [] })) },
    });
}

describe('paths', () => {
    test(
        'validate keeps the two paths plan reads from a working directory with spaces',
        validatePaths,
        60_000,
    );
});
