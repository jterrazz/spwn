import { compose, forgetRoot, home, loginOf, sheetOf } from '@spwn/core/engine/engine';
import { createSystem, realKernel } from '@spwn/core/engine/system';
import { data, loginKeychain, socket, state } from '@spwn/core/kernel/configuration/place';
import { background } from '@spwn/core/kernel/confirmation/context';
import { exit, FailureError } from '@spwn/core/kernel/failure/failure';
import { join } from 'node:path';

import { Process } from './engine.ts';
import { forgetting } from './forgetting.ts';
import { homeOf, openedOnce } from './homing.ts';
import { keychainOf } from './keying.ts';
import { heldOnce, Life, lived } from './life.ts';
import { composedOr, handed, told } from './opening.ts';
import { stamped } from './stamped.ts';

// invariant: the composition root of the shipped engine: it names the real kernel, and nothing it runs can choose
// another; a world of fake systems is composed by a proof, never here. The time it opened, its number and the stream
// it is held by are the kernel's. A program that cannot be composed refuses the start as the others do. The home that
// places it is the one the owner's preferences are read in, through the door that system opens, opened once for the
// start, the home and the keychain alike. The process it runs gives back, before anything, the rights a killed child
// of a plan may have left, which it has none of while no plan with an admin step runs on This Mac. A run that ended on
// a restart is composed and run again in this process, held by the same stream, over a system made anew, as the
// oracle's exec made it: its folder opened again, its keychain read again, and its time of opening its own. Once the
// last run has answered, the process is ended through the kernel, so nothing a call left pending holds it open.
const kernel = realKernel((code) => process.exit(code));
const variable = (name: string): string | undefined => (name === 'HOME' ? home() : undefined);
const place = state(variable);
const keychain = loginKeychain(variable);
const mac = process.platform === 'darwin';
const held = heldOnce(kernel.self.held);

// value: what one run of the engine makes for itself: the system, its door opened once for the run, the keychain read
// through it, and the time the run opened.
function anew(): {
    readonly login: ReturnType<typeof loginOf>;
    readonly since: string;
    readonly system: ReturnType<typeof createSystem>;
} {
    const created = createSystem(kernel);
    const system = { ...created, opened: openedOnce(created.opened) };
    return {
        login: loginOf(keychainOf(system, place, home() ?? '')),
        since: stamped(kernel.clock.now()),
        system,
    };
}

// value: the engine run for as long as it restarts, each run over what it made for itself; what a run was refused.
async function served(): Promise<FailureError | undefined> {
    let made = anew();
    let runs = 0;
    const life = new Life({
        foreign: async () => {
            const opened = await made.system.opened(place, home() ?? '');
            return 'refused' in opened ? opened.refused : '';
        },
        senses: {
            dial: kernel.dial,
            executable: kernel.self.executable,
            lstat: kernel.boot.lstat,
            stat: kernel.boot.stat,
        },
        state: place,
    });
    return await lived(life, async () => {
        if (runs > 0) {
            made = anew();
        }
        runs += 1;
        const { login, since, system } = made;
        const core = composedOr(() =>
            compose({
                home: homeOf(system, place, home() ?? ''),
                log: life.log(),
                process: life,
                programs: system.programs,
                started: { pid: kernel.self.pid, since, socket: join(place, socket) },
                ...(mac && keychain !== '' ? { keychain: login(keychain) } : {}),
                ...(mac ? { presence: sheetOf(system.programs) } : {}),
            }),
        );
        return core instanceof FailureError
            ? core
            : await new Process({
                  ...handed(core),
                  data: data(variable),
                  forget: async () => {
                      await forgetting(forgetRoot, kernel);
                  },
                  held,
                  home: home() ?? '',
                  life,
                  state: place,
                  system,
              }).run(background());
    });
}

const refused = await served();
if (refused !== undefined) {
    process.stderr.write(told(refused));
}
kernel.self.exit(refused === undefined ? 0 : exit(refused.mode.type));
