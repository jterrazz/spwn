import { forgetRoot, home, oldInstall } from '@spwn/core/engine/engine';
import { realKernel, rootPlan } from '@spwn/core/engine/system';
import { background } from '@spwn/core/kernel/confirmation/context';
import { exit, FailureError } from '@spwn/core/kernel/failure/failure';

import { Process } from './engine.ts';
import { forgetting } from './forgetting.ts';
import { shipped } from './guests.ts';
import { heldOnce, Life, lived } from './life.ts';
import { handed, told } from './opening.ts';
import { anew, composing, placesOf } from './shipped.ts';
import type { Shipping } from './shipped.ts';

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
const shipping: Shipping = {
    cwd: process.cwd(),
    executable: kernel.self.executable,
    home: home() ?? '',
    kernel,
    mac: process.platform === 'darwin',
};
const place = placesOf(shipping.home);
const held = heldOnce(kernel.self.held);

// value: the engine run for as long as it restarts, each run over what it made for itself; what a run was refused.
// The guest programs this build embeds are unpacked and held to their sums once for the process, and handed to every
// run's core; a build of the sources hands none.
async function served(): Promise<FailureError | undefined> {
    const shippedOnce = shipped();
    let made = anew(shipping);
    let runs = 0;
    const life = new Life({
        foreign: async () => {
            const opened = await made.system.opened(place.state, shipping.home);
            return 'refused' in opened ? opened.refused : '';
        },
        senses: {
            dial: kernel.dial,
            executable: kernel.self.executable,
            lstat: kernel.boot.lstat,
            stat: kernel.boot.stat,
        },
        state: place.state,
    });
    return await lived(life, async () => {
        if (runs > 0) {
            made = anew(shipping);
        }
        runs += 1;
        const { system } = made;
        const core = await composing(
            shipping,
            made,
            { ...made.world, log: life.log(), process: life },
            shippedOnce,
        );
        return core instanceof FailureError
            ? core
            : await new Process({
                  ...handed(core),
                  data: place.data,
                  forget: async () => {
                      await forgetting(forgetRoot, kernel);
                  },
                  held,
                  home: shipping.home,
                  keep: made.keep,
                  life,
                  state: place.state,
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

// invariant: the engine is served as `internal engine`, the words the app's process starts it by
// invariant: (`app/desktop/native/src/engine_child.rs`), or with no word, as its proofs run the build of the sources;
// invariant: any other words are refused as a usage, before a home is read or anything opened.
if (
    process.argv.length > 2 &&
    !(first === 'internal' && second === 'engine' && rest.length === 0)
) {
    process.stderr.write(
        `error: ${process.argv.slice(2).join(' ')} is no way this engine runs: it runs as internal engine, or as internal root-plan\n`,
    );
    kernel.self.exit(2);
}

const old = await oldInstall(shipping.home, async (path) => {
    const read = await kernel.boot.lstat(path);
    return 'value' in read || !['ENOENT', 'ENOTDIR'].includes(kernel.named(read.errno));
});
const refused = old ?? (await served());
if (refused !== undefined) {
    process.stderr.write(told(refused));
}
kernel.self.exit(refused === undefined ? 0 : exit(refused.mode.type));
