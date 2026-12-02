import { realKernel } from '@spwn/core/engine/system';
import { settled } from '@spwn/emulate';
import { guest, guestMarker } from '@spwn/emulate/shim';
import {
    chmodSync,
    existsSync,
    mkdtempSync,
    readFileSync,
    realpathSync,
    rmSync,
    writeFileSync,
} from 'node:fs';
import { join } from 'node:path';

import { gateSeeds } from './__setup__/draw.ts';
import { livedEmulated } from './__setup__/emulated-lives.ts';
import { machineOf } from './__setup__/emulated.ts';
import { drawn } from './__setup__/fuzzed.ts';
import { loaded } from './__setup__/ground.ts';
import type { Door, Kernel } from './__setup__/ground.ts';
import { lived, partedLives } from './__setup__/lived.ts';
import type { Lives } from './__setup__/lived.ts';
import { livesGate, livesLength, livesOf } from './__setup__/lives.ts';
import type { LifeStep } from './__setup__/lives.ts';
import { short, tally } from './__setup__/reach.ts';
import { parted, replayed } from './__setup__/replay.ts';
import type { Plan } from './__setup__/replay.ts';
import { hostSystem } from './__setup__/run.ts';
import type { Told } from './__setup__/said.ts';
import type { Step } from './__setup__/steps.ts';
import { laidScript } from './__setup__/streams.ts';

// value: the gate's seeds (`gateSeeds`) are a fixed list per system, so the gate is the same on every run; a long run
// asks for more by the file `make kernel-fuzz-long` writes, which holds the count and the first seed.
const gate = gateSeeds;

type Seeds = { readonly count: number; readonly first: number };

type Real = { readonly door: Door; readonly kernel: Kernel };

const ending = (code: number): never => {
    throw new Error(`the kernel fuzz asked the process to end with ${String(code)}`);
};

function asked(seeds: Seeds): Seeds {
    const file = join(import.meta.dir, '../../../.artifacts/kernel-fuzz/long');
    if (!existsSync(file)) {
        return seeds;
    }
    const [count, first] = readFileSync(file, 'utf8').trim().split(' ').map(Number);
    return { count: count ?? seeds.count, first: first ?? seeds.first };
}

// value: the real kernel of this process, its door loaded once from a folder of its own.
async function realOnce(): Promise<Real> {
    const kernel = realKernel(ending);
    const beside = realpathSync(mkdtempSync('/tmp/spwn-d-'));
    try {
        return { door: await loaded(kernel, beside), kernel };
    } finally {
        rmSync(beside, { force: true, recursive: true });
    }
}

// value: who this process is: its user, group, groups and mask, which the emulated process is made as.
function self(): { gid: number; groups: number[]; uid: number; umask: number } {
    const umask = process.umask(0o022);
    process.umask(umask);
    return {
        gid: process.getgid?.() ?? 0,
        groups: process.getgroups?.() ?? [],
        uid: process.getuid?.() ?? 0,
        umask,
    };
}

async function onReal(real: Real, plan: Plan): Promise<Told> {
    const root = realpathSync(mkdtempSync('/tmp/spwn-f-'));
    try {
        return await replayed({ ...real, clocked: true }, root, plan);
    } finally {
        Bun.spawnSync(['chmod', '-R', 'u+rwx', root]);
        chmodSync(root, 0o700);
        rmSync(root, { force: true, recursive: true });
    }
}

// value: the same sequence on the emulated kernel of this host's system, at a folder of the same path, made as this
// process is, so that every answer a path or a user is said in is the same.
async function onEmulated(steps: readonly Step[], root: string): Promise<Told> {
    const machine = machineOf(hostSystem);
    const owner = self();
    machine.lay(root, {}, owner);
    machine.lay(`${root}-door`, {}, owner);
    const kernel: Kernel = machine.process(owner);
    const door = await loaded(kernel, `${root}-door`);
    return await replayed({ door, kernel }, root, { steps });
}

// invariant: a seed's sequence is drawn from what the real kernel answers, and the emulated kernel is asked the very
// steps the real one played; up to the first step where they part, both drew alike.
async function differs(
    real: Real,
    plan: Plan,
): Promise<{ readonly part?: string; readonly told: Told }> {
    const told = await onReal(real, plan);
    const root = realpathSync('/tmp');
    const emulated = await onEmulated(told.steps, `${root}/spwn-f-emulated`);
    const part = parted(told, emulated);
    return part === undefined ? { told } : { part, told };
}

// invariant: a parting sequence is shrunk before it is said, within a bound: each step, from the last, is dropped when
// the two kernels still part without it, so what is printed is the few steps that make the difference.
async function shrunk<S>(
    parts: (steps: readonly S[]) => Promise<string | undefined>,
    steps: readonly S[],
): Promise<readonly S[]> {
    let kept = [...steps];
    for (let at = kept.length - 1; at >= 0; at -= 1) {
        const without = kept.filter((_step, index) => index !== at);
        if ((await parts(without)) !== undefined) {
            kept = without;
        }
    }
    return kept;
}

// value: a drawn sequence of processes and sockets on the real kernel, in a folder of its own it stands in.
async function livedReal(real: Real, steps: readonly LifeStep[]): Promise<Lives> {
    const root = realpathSync(mkdtempSync('/tmp/spwn-p-'));
    writeFileSync(join(root, 'laid'), laidScript, { mode: 0o755 });
    const held = await real.kernel.boot.openFolder(root);
    if ('errno' in held) {
        throw new Error(`the run's folder cannot be held: ${real.kernel.named(held.errno)}`);
    }
    try {
        return await lived({ door: real.door, held: held.value, kernel: real.kernel, root }, steps);
    } finally {
        await real.kernel.boot.close(held.value);
        rmSync(root, { force: true, recursive: true });
    }
}

// value: where a drawn sequence of processes parts between the two kernels; nothing when they agree.
async function livesDiffer(real: Real, steps: readonly LifeStep[]): Promise<string | undefined> {
    const told = await livedReal(real, steps);
    const root = `${realpathSync('/tmp')}/spwn-p-emulated`;
    const { lives } = await livedEmulated(hostSystem, steps, { owner: self(), root });
    return partedLives(told, lives, steps);
}

// invariant: the differential kernel fuzz is tier C: each seeded sequence runs on the real kernel, in a folder of its
// own on a marked throwaway guest, and on the emulated kernel of the guest's system, and every answer and the tree
// after them must be the same; a parting is printed with its seed and its sequence shrunk. The real runs of files reach
// every state the system brick's policy depends on, each at least ten times. On any other host the run fails, never
// skips green.
describe('fuzz.guest', () => {
    afterEach(settled);

    test(`the real and the emulated ${hostSystem} kernels answer every drawn sequence alike`, async () => {
        // Given - a marked guest, the real kernel with its door, and the seeds of this run
        expect(guest(guestMarker)).toBe(true);
        const real = await realOnce();
        const { count, first } = asked(gate);
        const parts: string[] = [];
        const counts = new Map<string, number>();
        const parting = async (steps: readonly Step[]): Promise<string | undefined> => {
            const { part } = await differs(real, { steps });
            return part;
        };

        // When - each seed's sequence runs on both kernels
        for (let seed = first; seed < first + count && parts.length < 3; seed += 1) {
            const { part, told } = await differs(real, drawn(seed));
            tally(counts, told);
            if (part !== undefined) {
                const kept = await shrunk(parting, told.steps);
                parts.push(
                    `seed ${String(seed)}: ${part}\nshrunk to ${String(kept.length)} steps: ${JSON.stringify(kept)}\nthere: ${String(await parting(kept))}`,
                );
            }
        }

        // Then - no sequence parts them, and the real runs reached every state of the policy
        expect(parts).toStrictEqual([]);
        expect(short(counts, 10)).toStrictEqual([]);
    }, 900_000);

    test(`the real and the emulated ${hostSystem} kernels answer every drawn life of processes alike`, async () => {
        // Given - a marked guest, the real kernel with its door, and the seeds of this run
        expect(guest(guestMarker)).toBe(true);
        const real = await realOnce();
        const { count, first } = asked(livesGate);
        const parts: string[] = [];

        // When - each seed's sequence of programs, signals and sockets runs on both kernels, pids said as labels
        for (let seed = first; seed < first + count && parts.length < 3; seed += 1) {
            const steps = livesOf(seed, livesLength);
            const part = await livesDiffer(real, steps);
            if (part !== undefined) {
                const kept = await shrunk(async (each) => await livesDiffer(real, each), steps);
                parts.push(
                    `seed ${String(seed)}: ${part}\nshrunk to ${String(kept.length)} steps: ${JSON.stringify(kept)}\nthere: ${String(await livesDiffer(real, kept))}`,
                );
            }
        }

        // Then - no sequence parts them: every answer, every errno, the names left and how each child ends
        expect(parts).toStrictEqual([]);
    }, 900_000);
});
