import { compose } from '@spwn/core';
import type { Guest } from '@spwn/core';
import {
    compose as composeEngine,
    devicesOf,
    forgetRoot,
    home,
    loginOf,
    oldInstall,
    sheetOf,
} from '@spwn/core/engine/engine';
import { createSystem, realKernel, rootPlan } from '@spwn/core/engine/system';
import { data, loginKeychain, socket, state } from '@spwn/core/kernel/configuration/place';
import { background } from '@spwn/core/kernel/confirmation/context';
import { exit, FailureError } from '@spwn/core/kernel/failure/failure';
import { join } from 'node:path';

import { configured, joined } from './composing.ts';
import { enclaveOf } from './enclaving.ts';
import { Process } from './engine.ts';
import { extensions } from './extensions.ts';
import { forgetting } from './forgetting.ts';
import { grounded } from './grounded.ts';
import { shipped } from './guests.ts';
import { homeOf, openedOnce } from './homing.ts';
import { housing } from './housing.ts';
import { keychainOf } from './keying.ts';
import { heldOnce, Life, lived } from './life.ts';
import { socketBytes } from './modes.ts';
import { composedOr, handed, told } from './opening.ts';
import { gitSearched, program } from './program.ts';
import { stamped } from './stamped.ts';
import { store } from './stored.ts';

// invariant: the composition root of the shipped engine: it names the real kernel, and nothing it runs can choose
// another; a world of fake systems is composed by a proof, never here. The time it opened, its number and the stream
// it is held by are the kernel's. A program that cannot be composed refuses the start as the others do. The home that
// places it is the one the owner's preferences are read in, through the door that system opens, opened once for the
// start, the home, the keychain and the device key alike: on a Mac the devices are handed the doors of a real one,
// its Secure Enclave, its sheet and its login keychain. Before anything is composed or opened, a home where the old
// program still stands refuses the start, read with no link followed and failing closed on anything but a path not
// there. The process it runs gives back, before anything, the rights a killed child of a plan may have left, which it
// has none of while no plan with an admin step runs on This Mac. A run that ended on a restart is composed and run
// again in this process, held by the same stream, over a system made anew, as the oracle's exec made it: its folder
// opened again, its keychain and its device key read again, and its time of opening its own. Once the last run has
// answered, the process is ended through the kernel, so nothing a call left pending holds it open.
const kernel = realKernel((code) => process.exit(code));
const variable = (name: string): string | undefined => (name === 'HOME' ? home() : undefined);
const place = state(variable);
const keychain = loginKeychain(variable);
const mac = process.platform === 'darwin';
const held = heldOnce(kernel.self.held);

// value: what one run of the engine makes for itself: the system, its door opened once for the run, the home, the
// keychain and the device key read through it, the world they are composed in, and the time the run opened.
function anew() {
    const created = createSystem(kernel);
    const system = { ...created, opened: openedOnce(created.opened) };
    const homed = homeOf(system, place, home() ?? '');
    const keys = keychainOf(system, place, home() ?? '');
    const login = loginOf(keys);
    const enclave = enclaveOf(system, place, home() ?? '');
    const since = stamped(kernel.clock.now());
    return {
        homed,
        system,
        world: {
            home: homed,
            programs: system.programs,
            started: { pid: kernel.self.pid, since, socket: join(place, socket) },
            ...(mac && keychain !== '' ? { keychain: login(keychain) } : {}),
            ...(mac && keychain !== ''
                ? { devices: devicesOf({ ...enclave, keychain: keys, login: keychain }) }
                : {}),
            ...(mac ? { presence: sheetOf(system.programs) } : {}),
        },
    };
}

// value: one run's composition: the data home looked at, then its system opened and the program grounded in the
// folder it was started from, with the configuration.yaml of that folder read through its door (Go
// `composition.go:507`), a file that holds no sections refusing the start, the journal and the Library beside the core
// and the extensions it lists, with the keep the journal is handed every act that ended through, and the store the
// engine carries, embedded when it was built; with neither, the engine is composed for its own calls alone, and keeps
// no journal. Either way its link is joined. A place whose socket no one could dial opens nothing, so the start it
// refuses has made nothing in the home (Go `app/specs/engine_test.go:574`).
async function composing(
    made: ReturnType<typeof anew>,
    world: Parameters<typeof composeEngine>[0],
    shippedOnce: Promise<readonly Guest[]>,
) {
    const { homed, system } = made;
    const looked =
        Buffer.byteLength(join(place, socket)) >= socketBytes
            ? 'no socket can be bound at this place'
            : await housing(system.looked, data(variable), home() ?? '');
    const opened =
        looked === undefined ? await system.opened(place, home() ?? '') : { refused: looked };
    const project =
        'refused' in opened
            ? undefined
            : await opened.local.files(process.cwd()).then(
                  (files) => ({ files, path: process.cwd() }),
                  () => undefined,
              );
    if ('refused' in opened || project === undefined) {
        return { core: joined(composedOr(() => composeEngine(world))) };
    }
    const sections = await configured(project.files);
    if (sections instanceof FailureError) {
        return { core: sections };
    }
    const guests = await shippedOnce;
    const { local } = opened;
    const composed = program({
        clock: () => new Date(kernel.clock.now()),
        data: data(variable),
        files: async (root) => await local.files(root),
        home: home() ?? '',
        path: gitSearched(process.platform),
        programs: system.programs,
        project: project.path,
        store: store(),
    });
    const grounds = grounded(local, {
        beside: composed.beside,
        data: data(variable),
        guests,
        home: homed,
        kernel,
        project,
        state: place,
        stores: composed.stores,
        system,
    });
    return {
        core: joined(
            composedOr(() =>
                compose({ ...world, configuration: sections }, grounds, ...extensions),
            ),
        ),
        keep: composed.keep,
    };
}

// value: the engine run for as long as it restarts, each run over what it made for itself; what a run was refused.
// The guest programs this build embeds are unpacked and held to their sums once for the process, and handed to every
// run's core; a build of the sources hands none.
async function served(): Promise<FailureError | undefined> {
    const shippedOnce = shipped();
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
        const { system } = made;
        const { core, keep } = await composing(
            made,
            { ...made.world, log: life.log(), process: life },
            shippedOnce,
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
                  keep,
                  life,
                  state: place,
                  system,
              }).run(background());
    });
}

// invariant: started as `internal root-plan`, this program is the child of one plan the engine started for that plan
// alone, as the oracle's is (Go `main.go:40`): it reads the engine on its input, answers on its output, opens no engine
// and composes nothing; what it failed with is said on its stream of errors.
const [first, second, ...rest] = process.argv.slice(2);
if (first === 'internal' && second === 'root-plan' && rest.length === 0) {
    try {
        await rootPlan(kernel);
    } catch (error) {
        process.stderr.write(`error: ${error instanceof Error ? error.message : String(error)}\n`);
        kernel.self.exit(1);
    }
    kernel.self.exit(0);
}

const old = await oldInstall(home() ?? '', async (path) => {
    const read = await kernel.boot.lstat(path);
    return 'value' in read || !['ENOENT', 'ENOTDIR'].includes(kernel.named(read.errno));
});
const refused = old ?? (await served());
if (refused !== undefined) {
    process.stderr.write(told(refused));
}
kernel.self.exit(refused === undefined ? 0 : exit(refused.mode.type));
