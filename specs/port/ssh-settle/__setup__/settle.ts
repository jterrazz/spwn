import { readFileSync } from 'node:fs';
import { parseArgs } from 'node:util';

import { agentChecks, askedAgent } from './agent-cases.ts';
import { capabilities } from './capabilities.ts';
import { checkOf } from './cases.ts';
import type { Run } from './cases.ts';
import { failures, lines } from './checks.ts';
import type { Check } from './checks.ts';
import { dialRuns } from './dial-cases.ts';
import { doorRuns, openDoor } from './door-cases.ts';
import { limitRuns } from './limits.ts';
import { linkRuns } from './oracle-link.ts';
import { story } from './story.ts';
import { worldOf } from './world.ts';
import type { Oracle } from './world.ts';

// value: the harness's one program, run as it is or built by `bun build --compile`: `capabilities` of ssh2 on the
// runtime, `link` against the Go oracle's program, or `story` against a real sshd, the two of them in the world file
// `--world` names; it prints each check and exits with the count of the checks that failed.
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

const link = async (oracle: Oracle): Promise<Check[]> => {
    const door = await openDoor(oracle);
    const checks = await asked([
        ...doorRuns(door, oracle),
        ...dialRuns(oracle),
        ...limitRuns(oracle),
        ...linkRuns(oracle),
    ]);
    door.close();
    return [
        ...checks,
        ...agentChecks('wire', await askedAgent(oracle, 'wire')),
        ...agentChecks('protocol', await askedAgent(oracle, 'protocol')),
    ];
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
        return await link(world.oracle);
    }
    if (command === 'story') {
        return await story(world.sshd);
    }
    throw new Error('usage: settle capabilities | link --world <file> | story --world <file>');
};

const checks = await run();
process.stdout.write(`${lines(checks).join('\n')}\n`);
process.exitCode = failures(checks).length;
