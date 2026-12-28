import type { Read } from '../../../apps/desktop/src/application/fleet/read.ts';
import { sealed } from '../../../apps/desktop/src/infrastructure/outbound/engine/deadline.ts';
import { factsOf } from '../../../apps/desktop/src/infrastructure/outbound/engine/facts.ts';
import { actsOf } from '../../../apps/desktop/src/infrastructure/outbound/engine/watched.ts';
import type {
    Heard,
    Transport,
} from '../../../apps/desktop/src/infrastructure/outbound/engine/watched.ts';
import { compose } from '../../../packages/core/engine/facts/composition.ts';
import { Clock } from '../../../packages/core/engine/facts/specs/facts/__setup__/clock.ts';
import { bind } from '../../../packages/core/kernel/call/call.ts';
import { carry } from '../../../packages/core/kernel/command/carried.ts';
import { background, withCancel } from '../../../packages/core/kernel/confirmation/context.ts';
import { failed } from '../../../packages/core/kernel/failure/failure.ts';
import { from, Mode } from '../../../packages/core/kernel/failure/mode.ts';
import { wire } from '../../../packages/core/kernel/schema/schema.ts';

// value: a read the acts of a window wait for, and one left to its watch.
const LISTS = ['machines.list', 'ports.list'] as const;
type List = (typeof LISTS)[number];
// value: what is true of the machine, one after the other: in the last, neither read can be made.
const TRUTHS = ['running', 'stopped', 'unread'] as const;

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

// value: the engine's own table over the two lists, whose reads take a while and say what was true when they began.
function engineOf(clock: Clock, draw: Draw, seed: number) {
    const on = { reads: 0, turns: 0 };
    const truth = () => TRUTHS[on.turns % TRUTHS.length] ?? 'running';
    const lists = LISTS.map((name) =>
        bind(
            {
                answers: wire.document('Listed', { state: wire.text() }),
                errors: [slow],
                example: name.replace('.', ' '),
                far: true,
                fresh: { after: ['machines.*'], most: 60 },
                inputs: {},
                mark: 'reads',
                name,
                summary: 'List them.',
            },
            async () => {
                const state = truth();
                on.reads += 1;
                await new Promise<void>((resolve) => {
                    clock.after(draw(300), resolve);
                });
                if (state === 'unread') {
                    throw slow.of(name);
                }
                return { state };
            },
        ),
    );
    const { acting, calls } = compose({
        after: clock.after,
        calls: lists,
        late: (about) => slow.of(about),
        now: clock.now,
        random: (count) => new Uint8Array(count).fill(seed),
    });
    return { acting, calls, on, truth };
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
                // invariant: a call hung up has nobody to answer.
                if (!context.signal.aborted) {
                    tells({ failure: carry(from(error)) });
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

const START = 'machines.start';

type Facts = ReturnType<typeof factsOf>;

// value: a page that draws one list. It may be left and opened, asked again by its own button, which leaves the list and
// takes it back, or by another reader beside it, and tried again where it says it could not be read.
function pageOf(facts: Facts, call: List) {
    const follow = facts({
        ...(call === LISTS[0] && { acted: true }),
        call,
        input: {},
        what: call,
    });
    const saw: { drawn: Read<unknown>; stop: (() => void) | undefined } = {
        drawn: { kind: 'waiting' },
        stop: undefined,
    };
    const opens = (again = false): void => {
        saw.stop ??= follow((read) => {
            saw.drawn = read;
        }, again);
    };
    const leaves = (): void => {
        saw.stop?.();
        saw.stop = undefined;
    };
    const presses = (): void => {
        leaves();
        opens(true);
    };
    const joins = (): void => {
        opens();
        follow(() => undefined, true)();
    };
    const retries = (): void => {
        const { drawn } = saw;
        const pending = drawn.kind === 'read' ? drawn.refresh : drawn;
        pending?.retry?.();
    };
    opens();
    return {
        drawn: () => saw.drawn,
        each: [leaves, opens, presses, joins, retries],
        leaves,
        opens,
    };
}

// value: a window that draws the two lists: what it draws, whether it is looked at, and an act it starts and ends.
function windowOf(clock: Clock, draw: Draw, engine: Engine) {
    const { cut, transport } = road(clock, draw, engine);
    const acts = actsOf();
    const listeners = new Set<(seen: boolean) => void>();
    const saw = { seen: true };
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
    const facts = factsOf({ acts, timer, transport: sealed(transport), visibility });
    const pages = LISTS.map((call) => pageOf(facts, call));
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
        cut,
        ends,
        isSeen: () => saw.seen,
        looks,
        pages,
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

// value: what a page draws, in one word: the state it says, `~` after one said old, or what it says in its place.
function wordOf(read: Read<unknown>): string {
    if (read.kind !== 'read' || !isListed(read.value)) {
        return read.kind;
    }
    if (read.refresh?.kind === 'unread') {
        return read.refresh.kind;
    }
    return `${read.value.state}${read.kept ? '~' : ''}`;
}

type Shown = ReturnType<typeof windowOf>;

// value: what one step may do, drawn by its number: an act that begins in a window, one that ends, a machine that changes,
// a window hidden or shown, a cut of its road, what a person does on a page, and time alone.
function stepsOf(windows: readonly Shown[], draw: Draw, engine: Engine) {
    const acting: Shown[] = [];
    const one = () => windows[draw(windows.length)];
    // invariant: only an act changes the machine, so nothing is false that no act could tell.
    const flips = (): void => {
        if (acting.length > 0) {
            engine.on.turns += 1;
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
    const uses = (): void => {
        const { each = [] } = one()?.pages[draw(LISTS.length)] ?? {};
        each[draw(each.length)]?.();
    };
    const each = [starts, ends, flips, flips, toggles, cuts, uses, uses, uses, () => undefined];
    return { acting, each, ends, flips };
}

// value: two windows over one engine, whose acts, cuts, hidings, presses and answers cross as the seed says, and whose
// machine changes while they act. When all is quiet, five seconds pass: what each page draws, what is true, and how many
// reads came of a minute in which nothing happens.
async function crossed(seed: number) {
    const [clock, draw] = [new Clock(), chance(seed)];
    const engine = engineOf(clock, draw, seed % 256);
    const windows = [windowOf(clock, draw, engine), windowOf(clock, draw, engine)];
    const pages = windows.flatMap((who) => who.pages);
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
    for (const page of pages) {
        page.opens();
    }
    flips();
    while (acting.length > 0) {
        ends();
    }
    await clock.pass(5000);
    const drawn = pages.map((page) => wordOf(page.drawn()));
    const before = engine.on.reads;
    await clock.pass(50_000);
    const reads = engine.on.reads - before;
    for (const page of pages) {
        page.leaves();
    }
    await clock.pass(1000);
    return { drawn, reads, truth: engine.truth() };
}

// value: what went wrong for one seed: a page that draws anything but the truth, or reads that never rest.
async function wrongOf(seed: number): Promise<readonly string[]> {
    const { drawn, reads, truth } = await crossed(seed);
    const isRight = drawn.every((word) => word === truth) && reads <= LISTS.length;
    return isRight
        ? []
        : [`${String(seed)}: ${drawn.join(' ')} of ${truth}, ${String(reads)} reads`];
}

// value: how many seeds one test runs, two windows each.
const SEEDS = 100;

describe('crossed', () => {
    // value: the first three thousand, and the hundreds where a failure the watch told was once lost.
    test.each([
        ...Array.from({ length: 30 }, (_, batch) => batch * SEEDS + 1),
        11_501,
        24_401,
        31_001,
        94_101,
    ])(
        'windows whose acts, cuts, presses and answers cross all draw what is true once all is quiet, a hundred seeds from %d',
        async (first) => {
            // Given - a machine that changes within the acts of two windows, and pages left, opened and asked again
            const wrong: string[] = [];
            for (let seed = first; seed < first + SEEDS; seed += 1) {
                wrong.push(...(await wrongOf(seed)));
            }

            // Then - each draws the truth, as true, and nothing is asked again and again after
            expect(wrong).toStrictEqual([]);
        },
    );
});
