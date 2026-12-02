import { home } from '@spwn/core/engine/engine';
import { statusOf } from '@spwn/core/engine/engine/contract';
import { createSystem, realKernel } from '@spwn/core/engine/system';
import { bind } from '@spwn/core/kernel/call/call';
import { socket, state } from '@spwn/core/kernel/configuration/place';
import { background } from '@spwn/core/kernel/confirmation/context';
import { exit } from '@spwn/core/kernel/failure/failure';
import { join } from 'node:path';

import { Process } from './engine.ts';
import { stamped } from './stamped.ts';

// invariant: the composition root of the shipped engine: it names the real kernel, and nothing it runs can choose
// another; a world of fake systems is composed by a proof, never here. The time it opened, its number and the stream
// it is held by are the kernel's.
const kernel = realKernel((code) => process.exit(code));
const since = stamped(kernel.clock.now());
const place = state((name) => (name === 'HOME' ? home() : undefined));
const status = bind(
    statusOf,
    async () =>
        await Promise.resolve({
            open: true,
            pid: kernel.self.pid,
            since,
            socket: join(place, socket),
        }),
);
const engine = new Process({
    calls: [status],
    held: kernel.self.held,
    home: home() ?? '',
    log: {
        write: (line) => {
            process.stderr.write(line);
        },
    },
    state: place,
    system: createSystem(kernel),
});
const refused = await engine.run(background());
if (refused !== undefined) {
    const { mode, subject } = refused;
    process.stderr.write(`${mode.when}: ${subject}\n  repair: ${mode.repair}\n`);
}
process.exitCode = refused === undefined ? 0 : exit(refused.mode.type);
