import { compose } from '@spwn/core';
import {
    compose as composeEngine,
    devicesOf,
    forgetRoot,
    home,
    loginOf,
    oldInstall,
    sheetOf,
} from '@spwn/core/engine/engine';
import { createSystem, realKernel } from '@spwn/core/engine/system';
import { data, loginKeychain, socket, state } from '@spwn/core/kernel/configuration/place';
import { background } from '@spwn/core/kernel/confirmation/context';
import { exit, FailureError } from '@spwn/core/kernel/failure/failure';
import { join } from 'node:path';

import { enclaveOf } from './enclaving.ts';
import { Process } from './engine.ts';
import { forgetting } from './forgetting.ts';
import { grounded } from './grounded.ts';
import { homeOf, openedOnce } from './homing.ts';
import { housing } from './housing.ts';
import { keychainOf } from './keying.ts';
import { composedOr, handed, told } from './opening.ts';
import { stamped } from './stamped.ts';

// invariant: the composition root of the shipped engine: it names the real kernel, and nothing it runs can choose
// another; a world of fake systems is composed by a proof, never here. The time it opened, its number and the stream
// it is held by are the kernel's. A program that cannot be composed refuses the start as the others do. The home that
// places it is the one the owner's preferences are read in, through the door that system opens, opened once for the
// start, the home, the keychain and the device key alike: on a Mac the devices are handed the doors of a real one,
// its Secure Enclave, its sheet and its login keychain. Before anything is composed or opened, a home where the old
// program still stands refuses the start, read with no link followed and failing closed on anything but a path not
// there. The process it runs gives back, before anything, the rights a killed child of a plan may have left, which it
// has none of while no plan with an admin step runs on This Mac. Once the run has answered, the process is ended
// through the kernel, so nothing a call left pending holds it open.
const kernel = realKernel((code) => process.exit(code));
const since = stamped(kernel.clock.now());
const variable = (name: string): string | undefined => (name === 'HOME' ? home() : undefined);
const place = state(variable);
const created = createSystem(kernel);
const system = { ...created, opened: openedOnce(created.opened) };
const keychain = loginKeychain(variable);
const mac = process.platform === 'darwin';
const homed = homeOf(system, place, home() ?? '');
const keys = keychainOf(system, place, home() ?? '');
const login = loginOf(keys);
const enclave = enclaveOf(system, place, home() ?? '');
const world = {
    home: homed,
    programs: system.programs,
    started: { pid: kernel.self.pid, since, socket: join(place, socket) },
    ...(mac && keychain !== '' ? { keychain: login(keychain) } : {}),
    ...(mac && keychain !== ''
        ? { devices: devicesOf({ ...enclave, keychain: keys, login: keychain }) }
        : {}),
    ...(mac ? { presence: sheetOf(system.programs) } : {}),
};
const old = await oldInstall(home() ?? '', async (path) => {
    const read = await kernel.boot.lstat(path);
    return 'value' in read || !['ENOENT', 'ENOTDIR'].includes(kernel.named(read.errno));
});
async function composing() {
    const looked = await housing(system.looked, data(variable), home() ?? '');
    const opened =
        looked === undefined ? await system.opened(place, home() ?? '') : { refused: looked };
    const project =
        'refused' in opened
            ? undefined
            : await opened.local.files(process.cwd()).then(
                  (files) => ({ files, path: process.cwd() }),
                  () => undefined,
              );
    return composedOr(() =>
        'refused' in opened || project === undefined
            ? composeEngine(world)
            : compose(
                  world,
                  grounded(opened.local, {
                      data: data(variable),
                      home: homed,
                      kernel,
                      project,
                      state: place,
                      system,
                  }),
              ),
    );
}
const core = old ?? (await composing());
const refused =
    core instanceof FailureError
        ? core
        : await new Process({
              ...handed(core),
              data: data(variable),
              forget: async () => {
                  await forgetting(forgetRoot, kernel);
              },
              held: kernel.self.held,
              home: home() ?? '',
              state: place,
              system,
          }).run(background());
if (refused !== undefined) {
    process.stderr.write(told(refused));
}
kernel.self.exit(refused === undefined ? 0 : exit(refused.mode.type));
