import { calls, home } from '@spwn/core/engine/engine';
import { createSystem, realKernel } from '@spwn/core/engine/system';
import { socket, state } from '@spwn/core/kernel/configuration/place';
import { background } from '@spwn/core/kernel/confirmation/context';
import { exit } from '@spwn/core/kernel/failure/failure';
import { join } from 'node:path';

import { Process } from './engine.ts';

// invariant: the composition root of the shipped engine: it names the real system, and nothing it runs can choose
// another; a world of fake systems is composed by a proof, never here.
const since = new Date().toISOString().replace(/\.\d{3}Z$/u, 'Z');
const place = state((name) => (name === 'HOME' ? home() : undefined));
const engine = new Process({
    calls: calls({ pid: process.pid, since, socket: join(place, socket) }),
    held: Bun.stdin.stream(),
    home: home() ?? '',
    log: {
        write: (line) => {
            process.stderr.write(line);
        },
    },
    state: place,
    system: createSystem(realKernel((code) => process.exit(code))),
});
const refused = await engine.run(background());
if (refused !== undefined) {
    const { mode, subject } = refused;
    process.stderr.write(`${mode.when}: ${subject}\n  repair: ${mode.repair}\n`);
}
process.exitCode = refused === undefined ? 0 : exit(refused.mode.type);
