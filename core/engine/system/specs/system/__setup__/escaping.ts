import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

import { temporaryFolder } from '../../../internal/infrastructure/local/__tests__/__setup__/temporary.ts';
import { context, install, Places, realSystem } from './installed.ts';

const places = new Places(temporaryFolder);
const escaped: number[] = [];

// value: how many descriptors this process holds.
function descriptors(): number {
    return readdirSync(process.platform === 'linux' ? '/proc/self/fd' : '/dev/fd').length;
}

// value: the descriptors this process holds once the count has stood still for a fifth of a second: the closing of a
// run's own streams trails its answer by a few milliseconds, longer on a loaded machine, so a count taken at the answer
// holds descriptors that are already on their way out.
async function settled(): Promise<number> {
    const deadline = Date.now() + 10_000;
    let last = descriptors();
    let steady = 0;
    while (steady < 10 && Date.now() < deadline) {
        await Bun.sleep(20);
        const now = descriptors();
        steady = now === last ? steady + 1 : 0;
        last = now;
    }
    return last;
}

// value: one run of a program that leaves a child of its own session holding its two streams, the child's number kept
// so the end of the script ends it.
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

// value: the one process that makes the measure: the descriptors it holds are the engine's alone, since no other test
// runs in it, and it says whether every run answered, then the count before and the count after, as one line.
await runEscaping();
const before = await settled();
const said = await Promise.all(Array.from({ length: 20 }, async () => await runEscaping()));
const after = await settled();

for (const pid of escaped) {
    try {
        process.kill(pid, 'SIGKILL');
    } catch {
        continue;
    }
}
places.end();

process.stdout.write(
    `${said.every((one) => one === 'started') ? 'answered' : 'silent'} ${String(before)} ${String(after)}`,
);
