import { chmodSync, mkdirSync, mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { background } from '../../../../../kernel/confirmation/context.ts';
import { deviceLine, guestHomes, lined } from '../../../__tests__/machine/keyed.ts';
import { Keyed } from '../../../internal/infrastructure/own/lockdown.ts';

const context = background();
const homes: string[] = [];

afterEach(() => {
    for (const home of homes.splice(0)) {
        rmSync(home, { force: true, recursive: true });
    }
});

// value: the step that writes the key, run by the real shell over a home laid in a folder, and the file it writes.
async function writing(system: string, home: string) {
    const [answered, line] = deviceLine();
    const laid = mkdtempSync(join(tmpdir(), 'again-'));
    homes.push(laid);
    mkdirSync(join(laid, '.ssh'));
    const steps = await new Keyed({ own: lined(answered) }).install(context, system);
    const step = steps.find(({ command }) => command.program === '/bin/sh');
    const words = (step?.command.args ?? []).map((word) => word.replaceAll(`/${home}`, laid));
    return {
        file: join(laid, '.ssh/authorized_keys'),
        line,
        run: (): number => Bun.spawnSync(['/bin/sh', ...words]).exitCode ?? -1,
    };
}

describe('again', () => {
    test.each(Object.entries(guestHomes))(
        'the key a guest on %s holds already is not written again, so a full disk never empties its file',
        async (system, home) => {
            // Given - a guest given the key once, whose file then takes no write
            const key = await writing(system, home);
            const first = key.run();
            chmodSync(key.file, 0o444);

            // When - its next start puts the key in again
            const again = key.run();

            // Then - answered, the key still there
            expect([first, again, readFileSync(key.file, 'utf8')]).toStrictEqual([
                0,
                0,
                `${key.line}\n`,
            ]);
        },
    );
});
