import { buildGuestOf, idOf, nextGuestOf, pinned } from '@spwn/core';
import { forgetRoot, home } from '@spwn/core/engine/engine';
import { carry } from '@spwn/core/engine/link';
import { realKernel, rootAsked, rootPlan } from '@spwn/core/engine/system';
import { linksOf, socket } from '@spwn/core/kernel/configuration/place';
import { background } from '@spwn/core/kernel/confirmation/context';
import { exit, FailureError } from '@spwn/core/kernel/failure/failure';
import { join } from 'node:path';

import { asking, askpassOf } from './asking.ts';
import { connected } from './connected.ts';
import { dialled, trusted } from './dialled.ts';
import type { Look } from './dialled.ts';
import { Process } from './engine.ts';
import { forgetting } from './forgetting.ts';
import { shipped } from './guests.ts';
import { keyOf } from './keyed.ts';
import { heldOnce, Life, lived } from './life.ts';
import { handed, told } from './opening.ts';
import { pipe } from './piped.ts';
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
// has none of where no face names the program that asks the owner, so no plan with an admin step runs on This Mac. A run that ended on a restart is composed and run
// again in this process, held by the same stream, over a system made anew, as the oracle's exec made it: its folder
// opened again, its keychain and its device key read again, and its time of opening its own. Once the last run has
// answered, the process is ended through the kernel, so nothing a call left pending holds it open.
const kernel = realKernel((code) => process.exit(code));

// invariant: started by sudo with the question of the rights of a plan as its one word, this program asks the owner
// and ends (`asking`, ADR-035): it composes no engine, opens nothing of the home, and keeps nothing.
const asked = await asking(process.argv.slice(2), {
    ask: async (question) => await rootAsked(kernel, background(), question),
    out: (text) => {
        process.stdout.write(text);
    },
});
if (asked !== undefined) {
    kernel.self.exit(asked);
}

// value: the file this process runs, every link followed; none when it cannot be read.
const resolved = await kernel.boot.realpath(kernel.self.executable);
const askpass = askpassOf({
    mac: process.platform === 'darwin',
    resolved: 'errno' in resolved ? undefined : resolved.value,
});
const shipping: Shipping = {
    askpass,
    cwd: process.cwd(),
    executable: kernel.self.executable,
    home: home() ?? '',
    kernel,
    mac: process.platform === 'darwin',
    told: (line) => {
        process.stderr.write(`${line}\n`);
    },
};
const place = placesOf(shipping.home);
const held = heldOnce(kernel.self.held);
const naming = { built: buildGuestOf, idOf, next: nextGuestOf, pinned };

// value: the engine run for as long as it restarts, each run over what it made for itself; what a run was refused.
// The guest programs this build embeds are listed by their recorded sums once for the process, and handed to every
// run's core, each left packed until a machine is written; a build of the sources hands none.
async function served(): Promise<FailureError | undefined> {
    const shippedOnce = shipped();
    let made = anew(shipping);
    let runs = 0;
    const life = new Life({
        foreign: async () => {
            const opened = await made.system.opened(place.state, shipping.home);
            return 'refused' in opened ? opened.refused : '';
        },
        links: linksOf(shipping.home),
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
            {
                ...made.world,
                log: life.log(),
                process: life,
            },
            shippedOnce,
        );
        return core instanceof FailureError
            ? core
            : await new Process({
                  ...handed(core),
                  beats: core.beats,
                  data: place.data,
                  forget: async () => {
                      await forgetting(forgetRoot(askpass), kernel);
                  },
                  held,
                  home: shipping.home,
                  keep: made.keep,
                  life,
                  named: { ...naming, identified: core.identified },
                  operations: made.operations,
                  random: kernel.random,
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

// value: a file of the home looked at with no link followed, none when nothing is at its path.
const looked: Look = async (path) => {
    const read = await kernel.boot.lstat(path);
    return 'value' in read ? read.value : undefined;
};

// value: whether an engine of this user answers on the socket at that path: trusted first, then dialled and let go.
async function answering(path: string): Promise<boolean> {
    if (place.state === '' || !(await trusted(path, looked, kernel.self.uid))) {
        return false;
    }
    const dial = await kernel.dial(path);
    if ('value' in dial) {
        dial.value.end();
        return true;
    }
    return false;
}

if (first === 'connect' && second === undefined) {
    const path = join(place.state, socket);
    try {
        const answer = await connected(process.stdin, async () => {
            if (!place.state || !(await trusted(path, looked, kernel.self.uid))) {
                throw new Error('untrusted engine socket');
            }
            return await dialled(path);
        });
        if (answer !== '') {
            process.stdout.write(answer);
            kernel.self.exit(0);
        }
    } catch {
        kernel.self.exit(1);
    }
    kernel.self.exit(1);
}

// invariant: started as `internal pipe <machine>`, this program is the ProxyCommand Spwn's own ssh configuration names
// (Go `main.go:137`): it asks the engine of this user where the machine runs, through its socket, dialled only once it
// is judged trusted with no link followed, then carries the session between its standard streams and the machine's
// port 22; it composes no engine and opens nothing of the home but that socket.
const [machine, ...more] = rest;
if (first === 'internal' && second === 'pipe' && machine !== undefined && more.length === 0) {
    const socketPath = join(place.state, socket);
    kernel.self.exit(
        await pipe(background(), machine, {
            answers: async () => await answering(socketPath),
            carry: async (context, address) => {
                await carry(context, address, process.stdin, process.stdout);
            },
            dial: async () => await dialled(socketPath),
            err: (text) => {
                process.stderr.write(text);
            },
        }),
    );
}

// invariant: started as `devices key`, this program prints this Mac's device key as the engine of this user answers it
// invariant: through its socket, dialled only once it is judged trusted with no link followed (plan amendment 135,
// invariant: N8); it composes no engine and opens nothing of the home but that socket.
if (first === 'devices' && second === 'key' && rest.length === 0) {
    const socketPath = join(place.state, socket);
    kernel.self.exit(
        await keyOf(background(), {
            answers: async () => await answering(socketPath),
            dial: async () => await dialled(socketPath),
            err: (text) => {
                process.stderr.write(text);
            },
            out: (text) => {
                process.stdout.write(text);
            },
        }),
    );
}

// invariant: the engine is served as `internal engine`, the words the app's process starts it by
// invariant: (`app/desktop/native/src/engine_child.rs`), or with no word, as its proofs run the build of the sources;
// invariant: any other words are refused as a usage, before a home is read or anything opened.
if (
    process.argv.length > 2 &&
    !(first === 'internal' && second === 'engine' && rest.length === 0)
) {
    process.stderr.write(
        `error: ${process.argv.slice(2).join(' ')} is no way this engine runs: it runs as internal engine, internal root-plan, internal pipe <machine>, or devices key\n`,
    );
    kernel.self.exit(2);
}

const refused = await served();
if (refused !== undefined) {
    process.stderr.write(told(refused));
}
kernel.self.exit(refused === undefined ? 0 : exit(refused.mode.type));
