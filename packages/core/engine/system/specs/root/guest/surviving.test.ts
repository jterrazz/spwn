import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

import { held } from '../../../../../kernel/failure/failure.ts';
import { context, install, Places, realSystem } from '../../../__tests__/environment/installed.ts';
import { admin, command } from '../../../__tests__/environment/plan.ts';
import { thrown } from '../../../__tests__/environment/runner.adapter.ts';
import { guest } from '../../../composition.ts';
import { temporaryFolder } from '../../../internal/infrastructure/local/__tests__/support/temporary.ts';

const places = new Places(temporaryFolder);
const left: number[] = [];

// value: whether a process of this computer is there.
function alive(pid: number): boolean {
    try {
        process.kill(pid, 0);
        return true;
    } catch {
        return false;
    }
}

// value: the pid a program wrote in a file, once it did.
async function pidIn(path: string): Promise<number> {
    while (!existsSync(path) || !readFileSync(path, 'utf8').endsWith('\n')) {
        await Bun.sleep(10);
    }
    return Number(readFileSync(path, 'utf8'));
}

afterAll(() => {
    for (const pid of left.filter((one) => alive(one))) {
        process.kill(pid, 'SIGKILL');
    }
    places.end();
});

describe('surviving', () => {
    // invariant: the bound of a step ends the program this Mac runs, and nothing the step began in a session of its
    // own, as a command in a guest is: the refusal says it may still run, and it does.
    test('a step past its bound ends here, and the work it began elsewhere is still there, as its refusal says', async () => {
        // Given - a step whose program waits, once the work it began has a session of its own and says so
        const place = places.place();
        const [work, waits] = [join(place, 'work'), join(place, 'waits')];
        const program = join(place, 'step');
        install(
            program,
            `#!/bin/sh\nperl -e 'use POSIX; POSIX::setsid(); open(F, ">", $ARGV[0]); print F "$$\\n"; close(F); sleep 60' '${work}' >/dev/null 2>&1 </dev/null &\nuntil [ -s '${work}' ]; do sleep 0.01; done\necho $$ > '${waits}'\nexec sleep 60\n`,
        );
        const clock = {
            now: () => 0,
            timer: async (): Promise<void> => {
                left.push(await pidIn(work), await pidIn(waits));
            },
        };
        const run = async (stepping: typeof context) =>
            await realSystem().programs.run(stepping, { program });
        const authorized = await guest('dev', true, run, clock).authorize(context, [
            admin('upgrade', 'apt-get', 'upgrade'),
        ]);

        // When - its bound passes, and its program had the time to end
        const told = held(
            await thrown(async () => await authorized.run(context, command('apt-get', 'upgrade'))),
        );
        const [began = 0, waited = 0] = left;
        while (alive(waited)) {
            await Bun.sleep(10);
        }

        // Then - the program is gone, the work it began is not, and the refusal never says it ended
        expect([alive(waited), alive(began)]).toStrictEqual([false, true]);
        expect(told?.mode.code).toBe('system.too-long');
        expect(told?.mode.when).toContain('what it started there may still run');
    }, 30_000);
});
