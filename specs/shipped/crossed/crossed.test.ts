import type { Read } from '../../../app/desktop/src/application/fleet/read.ts';
import { sealed } from '../../../app/desktop/src/infrastructure/outbound/engine/deadline.ts';
import { factsOf } from '../../../app/desktop/src/infrastructure/outbound/engine/facts.ts';
import { actsOf } from '../../../app/desktop/src/infrastructure/outbound/engine/watched.ts';
import type {
    Heard,
    Transport,
} from '../../../app/desktop/src/infrastructure/outbound/engine/watched.ts';
import { compose } from '../../../core/engine/facts/composition.ts';
import { Clock } from '../../../core/engine/facts/specs/facts/__setup__/clock.ts';
import { bind } from '../../../core/kernel/call/call.ts';
import { background, withCancel } from '../../../core/kernel/confirmation/context.ts';
import { failed } from '../../../core/kernel/failure/failure.ts';
import { Mode } from '../../../core/kernel/failure/mode.ts';
import { wire } from '../../../core/kernel/schema/schema.ts';

const CALL = 'machines.list';
const START = 'machines.start';

const slow = new Mode({
    code: 'proof.slow',
    repair: 'wait',
    type: failed,
    when: 'the read was too slow',
});

type Draw = (below: number) => number;

// value: a chance that says the same each time it is given the same seed.
function chance(seed: number): Draw {
    let state = seed;
    return (below) => {
        state = (state * 1_103_515_245 + 12_345) % 2_147_483_648;
        return Math.floor((state / 2_147_483_648) * below);
    };
}

// value: the engine's own table over one list, whose read takes a while and says what was true when it began.
function engineOf(clock: Clock, draw: Draw, seed: number) {
    const on = { reads: 0, truth: 'running' };
    const list = bind(
        {
            answers: wire.document('Listed', { state: wire.text() }),
            errors: [slow],
            example: 'machines list',
            far: true,
            fresh: { after: ['machines.*'], most: 60 },
            inputs: {},
            mark: 'reads',
            name: CALL,
            summary: 'List the machines.',
        },
        async () => {
            const { truth } = on;
            on.reads += 1;
            await new Promise<void>((resolve) => {
                clock.after(draw(300), resolve);
            });
            return { state: truth };
        },
    );
    const { acting, calls } = compose({
        after: clock.after,
        calls: [list],
        late: (about) => slow.of(about),
        now: clock.now,
        random: (count) => new Uint8Array(count).fill(seed),
    });
    return { acting, calls, on };
}

type Engine = ReturnType<typeof engineOf>;

// value: the road between a window and the engine: each line takes its time and none passes another of its call, and a
// cut ends every call open.
function road(clock: Clock, draw: Draw, engine: Engine) {
    const open = new Set<() => void>();
    const transport: Transport = (name, input, heard) => {
        const [context, cancel] = withCancel(background());
        const call = engine.calls.find((one) => one.meta().name === name);
        const says = (one: Heard): void => {
            if (open.has(cut)) {
                heard(one);
            }
        };
        const [there, back] = [draw(100), draw(100)];
        const tells = (said: unknown): void => {
            clock.after(back, () => {
                says({ kind: 'line', line: JSON.stringify(said) });
            });
        };
        const hang = (): void => {
            open.delete(cut);
            cancel();
        };
        function cut(): void {
            says({ at: '/example/engine.sock', kind: 'absent', said: 'no' });
            hang();
        }
        const asks = async (): Promise<void> => {
            try {
                const answer = await call?.invoke(context, JSON.stringify(input), (each) => {
                    tells({ each });
                });
                tells({ answer });
            } catch (error) {
                // invariant: a call hung up has nobody to answer; any other failure is the proof's.
                if (!context.signal.aborted) {
                    throw error;
                }
            }
        };
        open.add(cut);
        const going: Promise<void>[] = [];
        clock.after(there, () => {
            going.push(asks());
        });
        return hang;
    };
    return {
        cut: () => {
            for (const one of open) {
                one();
            }
        },
        transport,
    };
}

// value: a window that draws the list: what it draws, whether it is looked at, and an act it starts and ends.
function windowOf(clock: Clock, draw: Draw, engine: Engine) {
    const { cut, transport } = road(clock, draw, engine);
    const acts = actsOf();
    const listeners = new Set<(seen: boolean) => void>();
    const saw: { drawn: Read<unknown>; seen: boolean } = { drawn: { kind: 'waiting' }, seen: true };
    const visibility = {
        current: () => saw.seen,
        listen: (listener: (seen: boolean) => void) => {
            listeners.add(listener);
            return () => {
                listeners.delete(listener);
            };
        },
    };
    const timer = { after: clock.after, now: () => new Date(clock.now()) };
    const wanted = { after: 'every', call: CALL, input: {}, what: 'machines' } as const;
    const close = factsOf({ acts, timer, transport: sealed(transport), visibility })(wanted)(
        (read) => {
            saw.drawn = read;
        },
    );
    const running: (() => void)[] = [];
    const looks = (seen: boolean): void => {
        saw.seen = seen;
        for (const listener of listeners) {
            listener(seen);
        }
    };
    const ends = (): void => {
        const ended = running.shift();
        if (ended !== undefined) {
            ended();
            acts.answered(START);
        }
    };
    return {
        close,
        cut,
        drawn: () => saw.drawn,
        ends,
        isSeen: () => saw.seen,
        looks,
        starts: () => {
            running.push(engine.acting(START));
        },
        toggles: () => {
            looks(!saw.seen);
        },
    };
}

const isListed = (value: unknown): value is { readonly state: string } =>
    typeof value === 'object' && value !== null && 'state' in value;

// value: what a window draws, in one word: the state it says, `~` after one said old, or what it says in its place.
function wordOf(read: Read<unknown>): string {
    if (read.kind !== 'read' || !isListed(read.value)) {
        return read.kind;
    }
    return `${read.value.state}${read.kept ? '~' : ''}`;
}

type Shown = ReturnType<typeof windowOf>;

// value: what one step may do, drawn by its number: an act that begins in a window, one that ends, a machine that stops
// or starts again, a window hidden or shown, a cut of its road, and time alone.
function stepsOf(windows: readonly Shown[], draw: Draw, engine: Engine) {
    const acting: Shown[] = [];
    const one = () => windows[draw(windows.length)];
    // invariant: only an act changes the machine, so nothing is false that no act could tell.
    const flips = (): void => {
        if (acting.length > 0) {
            engine.on.truth = engine.on.truth === 'running' ? 'stopped' : 'running';
        }
    };
    const starts = (): void => {
        const who = one();
        if (who !== undefined) {
            acting.push(who);
            who.starts();
        }
    };
    const toggles = (): void => {
        one()?.toggles();
    };
    const cuts = (): void => {
        one()?.cut();
    };
    const ends = (): void => {
        acting.shift()?.ends();
    };
    const each = [starts, ends, flips, flips, toggles, cuts, () => undefined];
    return { acting, each, ends, flips };
}

// value: two windows over one engine, whose acts, cuts, hidings and answers cross as the seed says, and whose machine stops
// and starts again while they act. When all is quiet, five seconds pass: what each draws, what is true, and how many
// reads came of a minute in which nothing happens.
async function crossed(seed: number) {
    const [clock, draw] = [new Clock(), chance(seed)];
    const engine = engineOf(clock, draw, seed % 256);
    const windows = [windowOf(clock, draw, engine), windowOf(clock, draw, engine)];
    const { acting, each, ends, flips } = stepsOf(windows, draw, engine);
    for (let step = 0; step < 60; step += 1) {
        each[draw(each.length)]?.();
        await clock.pass(draw(400));
    }
    // invariant: who is hidden looks again while the acts still run, so the last answers cross their end too.
    for (const who of windows.filter((shown) => !shown.isSeen())) {
        who.looks(true);
        flips();
        await clock.pass(draw(400));
    }
    flips();
    while (acting.length > 0) {
        ends();
    }
    await clock.pass(5000);
    const drawn = windows.map((who) => wordOf(who.drawn()));
    const before = engine.on.reads;
    await clock.pass(50_000);
    const reads = engine.on.reads - before;
    for (const who of windows) {
        who.close();
    }
    await clock.pass(1000);
    return { drawn, reads, truth: engine.on.truth };
}

describe('crossed', () => {
    test.each(Array.from({ length: 300 }, (_, seed) => seed + 1))(
        'two windows whose acts, cuts and answers cross both draw what is true once all is quiet, seed %d',
        async (seed) => {
            // Given - a machine that stops and starts again within the acts of two windows
            const { drawn, reads, truth } = await crossed(seed);

            // Then - each draws the truth, as true, and nothing is asked again and again after
            expect(drawn).toStrictEqual([truth, truth]);
            expect(reads).toBeLessThanOrEqual(1);
        },
    );
});
