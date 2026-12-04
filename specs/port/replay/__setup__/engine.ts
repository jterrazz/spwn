import { home } from '@spwn/core/engine/engine';
import { realKernel } from '@spwn/core/engine/system';
import { background } from '@spwn/core/kernel/confirmation/context';
import { exit, FailureError } from '@spwn/core/kernel/failure/failure';

import { Process } from '../../../../app/engine/engine.ts';
import { shipped } from '../../../../app/engine/guests.ts';
import { heldOnce, Life, lived } from '../../../../app/engine/life.ts';
import { handed, told } from '../../../../app/engine/opening.ts';
import { anew, composing, placesOf } from '../../../../app/engine/shipped.ts';
import type { Shipping } from '../../../../app/engine/shipped.ts';

// value: the clock of the recording, as the oracle's `fake.Clock` of `app/specs/recorded_test.go` runs it: from the
// epoch, one minute later at each reading.
const step = 60_000;

function stepped(): { readonly now: () => Date } {
    let moment = 0;
    return {
        now: (): Date => {
            const at = new Date(moment);
            moment += step;
            return at;
        },
    };
}

const recordedClock = stepped();

// invariant: the engine of the recording's world composes the shipped program's core and process as
// invariant: `app/engine/engine.bin.ts` does, in the home and the folder it is started in, with the clock of the
// invariant: recording (`fake.Clock` of `app/specs/recorded_test.go`). It is one run and no more: it is never made anew
// invariant: on a restart, forgets no right of a plan, reads no old install and no words, which the replay never asks;
// invariant: so a change to those parts of `engine.bin.ts` is proved by its own tests, never by the replay. It runs
// invariant: until its stdin ends; then its kernel lets go of its socket and its lock, and the process, which only a
// invariant: command's entry may end by exit, kills itself with nothing left pending: its end is that signal whatever
// invariant: its code, and the replay never reads it, so a refused end is told on stderr alone and proves nothing the
// invariant: replay compares. It is never shipped.
const kernel = realKernel((code) => {
    throw new Error('the process was asked to end', { cause: code });
});
// invariant: the recording's world is composed off a Mac on every system, as the oracle's engine recorded it: no This
// invariant: Mac in its lists or its tree (the row "This Mac in the list of machines…" of `divergences.md`), which
// invariant: `app/engine/specs/whole/life/` and `story/` prove on a Mac through the shipped engine itself.
const shipping: Shipping = {
    cwd: process.cwd(),
    executable: kernel.self.executable,
    home: home() ?? '',
    kernel,
    mac: false,
};
const place = placesOf(shipping.home);
const held = heldOnce(kernel.self.held);

async function served(): Promise<FailureError | undefined> {
    const shippedOnce = shipped();
    const made = anew(shipping);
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
        const core = await composing(
            shipping,
            made,
            { ...made.world, clock: recordedClock, log: life.log(), process: life },
            shippedOnce,
        );
        return core instanceof FailureError
            ? core
            : await new Process({
                  ...handed(core),
                  data: place.data,
                  forget: async () => {
                      await Promise.resolve();
                  },
                  held,
                  home: shipping.home,
                  keep: made.keep,
                  life,
                  state: place.state,
                  system: made.system,
              }).run(background());
    });
}

const refused = await served();
if (refused !== undefined) {
    process.stderr.write(told(refused));
}
const code = refused === undefined ? 0 : exit(refused.mode.type);
try {
    kernel.self.exit(code);
} catch {
    process.kill(process.pid, 'SIGKILL');
}
