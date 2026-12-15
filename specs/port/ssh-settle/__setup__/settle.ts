import { readFileSync } from 'node:fs';
import { parseArgs } from 'node:util';

import { capabilities } from './capabilities.ts';
import { checkOf } from './cases.ts';
import type { Run } from './cases.ts';
import { failures, lines } from './checks.ts';
import type { Check } from './checks.ts';
import { dialRuns } from './dial-cases.ts';
import { doorRuns, openDoor } from './door-cases.ts';
import { limitRuns } from './limits.ts';
import { story } from './story.ts';
import { worldOf } from './world.ts';

// value: the harness's one program, run as it is or built by `bun build --compile`: `capabilities` of ssh2 on the
// runtime, `link` the TypeScript door and dial met by ssh2's peers, or `story` against a real sshd, the two of them in
// the world file `--world` names; it prints each check and exits with the count of the checks that failed.
const { positionals, values } = parseArgs({
    allowPositionals: true,
    options: { world: { type: 'string' } },
});

const asked = async (runs: readonly Run[]): Promise<Check[]> => {
    const checks: Check[] = [];
    for (const each of runs) {
        checks.push(checkOf(await each.run()));
    }
    return checks;
};

const link = async (tsKey: string): Promise<Check[]> => {
    const door = await openDoor(tsKey);
    const checks = await asked([...doorRuns(door), ...dialRuns(tsKey), ...limitRuns()]);
    door.close();
    return checks;
};

const run = async (): Promise<Check[]> => {
    const command = positionals[0];
    if (command === 'capabilities') {
        return capabilities();
    }
    if (values.world === undefined) {
        throw new Error('--world is needed');
    }
    const world = worldOf(readFileSync(values.world, 'utf8'));
    if (command === 'link') {
        return await link(world.tsKey);
    }
    if (command === 'story') {
        return await story(world.sshd);
    }
    throw new Error('usage: settle capabilities | link --world <file> | story --world <file>');
};

const checks = await run();
process.stdout.write(`${lines(checks).join('\n')}\n`);
process.exitCode = failures(checks).length;
