import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

import { temporaryFolder } from '../../../internal/infrastructure/local/__tests__/__setup__/temporary.ts';
import { context, install, Places, realSystem } from '../__setup__/installed.ts';

const places = new Places(temporaryFolder);
const escaped: number[] = [];

afterEach(() => {
    for (const pid of escaped.splice(0)) {
        try {
            process.kill(pid, 'SIGKILL');
        } catch {
            continue;
        }
    }
    places.end();
});

// value: how many descriptors this process holds.
function descriptors(): number {
    return readdirSync(process.platform === 'linux' ? '/proc/self/fd' : '/dev/fd').length;
}

// value: one run of a program that leaves a child of its own session holding its two streams, the child's number kept
// so the test ends it.
async function runEscaping(): Promise<string> {
    const place = places.place();
    const pid = join(place, 'pid');
    install(
        join(place, 'escapes'),
        `#!/bin/sh\nperl -e 'use POSIX; POSIX::setsid(); sleep 30' &\necho $! > '${pid}'\nprintf started\n`,
    );
    const ran = await realSystem().programs.run(context, { program: join(place, 'escapes') });
    escaped.push(Number(readFileSync(pid, 'utf8').trim()));
    return ran.output;
}

describe('escaped', () => {
    test('a child that leaves the group and holds the streams costs the engine no descriptor once the run answered', async () => {
        // Given - one run made already, and the descriptors the engine holds after it
        await runEscaping();
        const before = descriptors();

        // When - twenty more such runs answer
        const said = await Promise.all(Array.from({ length: 20 }, async () => await runEscaping()));
        await Bun.sleep(50);

        // Then - each answered what was said, and the engine holds as many descriptors as before
        expect([said.every((one) => one === 'started'), descriptors()]).toStrictEqual([
            true,
            before,
        ]);
    }, 20_000);
});
