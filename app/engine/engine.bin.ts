import { compose, home, loginOf, sheetOf } from '@spwn/core/engine/engine';
import { createSystem, realKernel } from '@spwn/core/engine/system';
import { data, loginKeychain, socket, state } from '@spwn/core/kernel/configuration/place';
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
const variable = (name: string): string | undefined => (name === 'HOME' ? home() : undefined);
const place = state(variable);
const system = createSystem(kernel);
const keychain = loginKeychain(variable);
const mac = process.platform === 'darwin';
const core = compose({
    programs: system.programs,
    started: { pid: kernel.self.pid, since, socket: join(place, socket) },
    ...(mac && keychain !== '' ? { keychain: loginOf(system.programs)(keychain) } : {}),
    ...(mac ? { presence: sheetOf(system.programs) } : {}),
});
const engine = new Process({
    agent: core.agent,
    calls: core.calls,
    data: data(variable),
    held: kernel.self.held,
    remember: core.remember,
    home: home() ?? '',
    log: {
        write: (line) => {
            process.stderr.write(line);
        },
    },
    state: place,
    system,
});
const refused = await engine.run(background());
if (refused !== undefined) {
    const { mode, subject } = refused;
    process.stderr.write(`${mode.when}: ${subject}\n  repair: ${mode.repair}\n`);
}
process.exitCode = refused === undefined ? 0 : exit(refused.mode.type);
