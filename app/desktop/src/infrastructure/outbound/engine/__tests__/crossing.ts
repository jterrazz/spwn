import type { Read } from '../../../../application/fleet/read.ts';
import { factsOf } from '../facts.ts';
import {
    ABSENT,
    changed,
    clock,
    eyes,
    heard,
    holding,
    line,
    timeOf,
} from '../fleet/__tests__/bench.ts';
import { actsOf } from '../watched.ts';

const CALL = 'machines.list';

// value: the same numbers below `most` for the same seed.
function chances(seed: number): (most: number) => number {
    let at = seed;
    return (most) => {
        at = (at * 1_103_515_245 + 12_345) % 2_147_483_648;
        return Math.floor((at / 2_147_483_648) * most);
    };
}

type Drawn = { best: number; isRead: boolean; last: Read<unknown>; readonly wrong: string[] };

// value: what the window draws of a truth that only grows. `wrong` is what it must never: an older truth after a newer
// one, or one of before a cut or a sleep as if it were now.
function drawing(seed: number) {
    const drawn: Drawn = { best: 0, isRead: false, last: { kind: 'waiting' }, wrong: [] };
    const hears = (read: Read<unknown>): void => {
        drawn.last = read;
        if (read.kind === 'read') {
            const value = Number(read.value);
            if (value < drawn.best || (!read.kept && !drawn.isRead)) {
                drawn.wrong.push(`${String(seed)}: ${String(value)} after ${String(drawn.best)}`);
            }
            drawn.best = Math.max(drawn.best, value);
        }
    };
    return { drawn, hears };
}

// value: the calls of the window, each holding the truth of the moment it was asked, answered in chance's order.
function calling(engine: ReturnType<typeof holding>, chance: (most: number) => number) {
    const answers = new Map<unknown, number>();
    const open = () => engine.of(CALL).filter((one) => !one.hung() && (answers.get(one) ?? 0) > 0);
    return {
        answer: (): boolean => {
            const all = open();
            const one = all[chance(all.length)];
            const value = answers.get(one);
            answers.set(one, 0);
            one?.tell(line({ answer: value }));
            return one !== undefined;
        },
        take: (truth: number): void => {
            for (const one of engine.of(CALL).filter((call) => !answers.has(call))) {
                answers.set(one, truth);
            }
        },
    };
}

// value: a window that draws one fact, and an engine that reads its truth for its watch and for each call, tells each
// when chance says, and may end or be hidden from.
function world(seed: number) {
    const [chance, engine, timer, acts] = [chances(seed), holding(), clock(), actsOf()];
    const [{ see, visibility }, { drawn, hears }] = [eyes(), drawing(seed)];
    const calls = calling(engine, chance);
    const on = { epoch: 1, rev: 0, truth: 1 };
    const reads: { at: number; value: number }[] = [];
    const facts = factsOf({ acts, timer, transport: engine.transport, visibility });
    facts({ after: 'every', call: CALL, input: {}, what: 'machines' })(hears);
    const reading = (): void => {
        reads.push({ at: timeOf(timer), value: on.truth });
    };
    const tells = async (): Promise<void> => {
        const { at, value } = reads.shift() ?? { at: timeOf(timer), value: on.truth };
        on.rev += 1;
        drawn.isRead = true;
        const told = { at, epoch: `e${String(on.epoch)}`, rev: on.rev };
        await changed(engine, CALL, { answer: value }, told);
    };
    const answers = (): void => {
        const wasRead = drawn.isRead;
        drawn.isRead = true;
        drawn.isRead = calls.answer() || wasRead;
    };
    const grows = (): void => {
        on.truth += 1;
    };
    const acting = (): void => {
        grows();
        acts.answered('machines.start');
    };
    const ends = (): void => {
        on.epoch += 1;
        on.rev = 0;
        drawn.isRead = false;
        reads.length = 0;
        engine.of('facts.watch').at(-1)?.tell(ABSENT);
        timer.pass(5000);
    };
    const sleeps = (): void => {
        see(false);
        drawn.isRead = false;
        on.truth += chance(2);
        timer.pass(1000);
        see(true);
    };
    // invariant: no two steps share an instant, and a call reads the truth of the moment it is asked.
    const step = async (run: () => Promise<void> | void): Promise<void> => {
        timer.pass(1);
        await run();
        await Promise.resolve();
        calls.take(on.truth);
    };
    const steps = [grows, reading, tells, tells, answers, answers, acting, ends, sleeps];
    return { chance, drawn, on, step, steps, tells };
}

/** Crosses the answers of one seed in chance's order, then lets the engine read once more: what was drawn wrongly. */
export async function crossed(seed: number): Promise<readonly string[]> {
    const { chance, drawn, on, step, steps, tells } = world(seed);
    await step(() => undefined);
    for (let count = 0; count < 60; count += 1) {
        await step(steps[chance(steps.length)] ?? tells);
    }
    // invariant: every reading still on its way is told, then one of now.
    for (let count = 0; count < 70; count += 1) {
        await step(tells);
    }
    const { last, wrong } = drawn;
    const isTrue = last.kind === 'read' && !last.kept && last.value === on.truth;
    return isTrue ? wrong : [...wrong, `${String(seed)}: ends on ${JSON.stringify(last)}`];
}

/** What is drawn of one fact when the watch tells it at `told` ms and its call, asked at `asked` ms, answers after. */
export async function late(asked: number, told: number): Promise<Read<unknown> | undefined> {
    const [engine, timer] = [holding(), clock()];
    const start = timeOf(timer);
    timer.pass(asked);
    const reads = heard(
        factsOf({ timer, transport: engine.transport })({
            after: 'every',
            call: CALL,
            input: {},
            what: 'machines',
        }),
    );
    timer.pass(100);
    await changed(engine, CALL, { answer: 'told' }, { at: start + told });
    engine.of(CALL)[0]?.tell(line({ answer: 'asked' }));
    timer.pass(60_000);
    return reads.at(-1);
}
