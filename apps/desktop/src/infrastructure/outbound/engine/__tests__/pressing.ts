import type { Read } from '../../../../application/fleet/read.ts';
import { factsOf } from '../facts.ts';
import { ABSENT, changed, clock, holding, line, timeOf } from '../fleet/__tests__/bench.ts';
import refusals from '../fleet/refusals.generated.json' with { type: 'json' };
import { waitsOf } from '../transport.ts';

const CALL = 'ports.list';
const EVENTS = ['press', 'press again', 'old failure', 'answer', 'failure', 'restart'] as const;
type Event = (typeof EVENTS)[number];
export type Button = 'banner' | 'page';

// value: every order of every choice of the events.
function ordersOf(left: readonly Event[]): readonly (readonly Event[])[] {
    return [
        [],
        ...left.flatMap((one) =>
            ordersOf(left.filter((other) => other !== one)).map((rest) => [one, ...rest]),
        ),
    ];
}

export const ORDERS = ordersOf(EVENTS).filter((order) => order.includes('old failure'));

type Standing = { readonly isUnread: boolean; readonly value: unknown };

const retryOf = (read: Read<unknown> | undefined) =>
    read?.kind === 'read' ? read.refresh?.retry : read?.retry;

function standingOf(read: Read<unknown> | undefined): Standing {
    if (read?.kind !== 'read') {
        return { isUnread: read?.kind === 'unread', value: undefined };
    }
    return { isUnread: read.refresh?.kind === 'unread', value: read.value };
}

const failing = (code: string) => ({ failure: { code, when: 'the guest is asleep' } });

// value: a window that shows one fact, and the button its page and its banner offer.
function shown() {
    const [engine, timer, waits] = [holding(), clock(), waitsOf()];
    const began = timeOf(timer);
    const offers: { banner?: (() => void) | undefined; page?: (() => void) | undefined } = {};
    const on = { epoch: 1, isPressed: false, last: undefined as Read<unknown> | undefined, rev: 0 };
    waits.waiting((read) => {
        offers.banner = read?.retry;
    });
    factsOf({ timer, transport: engine.transport, waits })({
        call: CALL,
        input: {},
        what: 'the ports',
    })((read) => {
        on.last = read;
        offers.page = retryOf(read);
    });
    const open = () => engine.of(CALL).filter((one) => !one.hung());
    const fails = async (at: number): Promise<void> => {
        on.rev += 1;
        const told = { at, epoch: `e${String(on.epoch)}`, rev: on.rev };
        await changed(engine, CALL, failing('ports.unread'), told);
    };
    return { began, engine, fails, offers, on, open, timer };
}

type Shown = ReturnType<typeof shown>;

// value: the call still open ends as said, and what is then drawn is not what was expected of it.
function endedWrong(
    { on, open }: Shown,
    said: Readonly<Record<string, unknown>>,
    expected: Standing,
): readonly string[] {
    const call = open().at(-1);
    call?.tell(line(said));
    const now = standingOf(on.last);
    const isExpected =
        now.isUnread === expected.isUnread && (expected.isUnread || now.value === expected.value);
    return call === undefined || isExpected
        ? []
        : [`its own end is not drawn: ${JSON.stringify(now)}`];
}

const FAILED: Standing = { isUnread: true, value: undefined };

function pressedWrong({ offers, on, open, timer }: Shown, button: Button): readonly string[] {
    // invariant: the button of a wait comes after four seconds of it.
    timer.pass(offers[button] === undefined ? 4000 : 0);
    const pressed = offers[button];
    pressed?.();
    on.isPressed ||= pressed !== undefined;
    return pressed !== undefined && (open().length !== 1 || standingOf(on.last).isUnread)
        ? [`a press asks ${String(open().length)}, and draws ${String(on.last?.kind)}`]
        : [];
}

async function oldWrong({ began, fails, on, open }: Shown): Promise<readonly string[]> {
    const before = JSON.stringify(standingOf(on.last));
    const asked = open().length;
    await fails(began);
    const isTurned = on.isPressed && before !== JSON.stringify(standingOf(on.last));
    return [
        ...(isTurned ? [`the old failure turned ${before}`] : []),
        ...(open().length < asked ? ['the old failure hung up a read'] : []),
    ];
}

async function restarts({ engine, on, timer }: Shown): Promise<readonly string[]> {
    engine.of('facts.watch').at(-1)?.tell(ABSENT);
    on.epoch += 1;
    on.rev = 0;
    timer.pass(5000);
    await Promise.resolve();
    return [];
}

// value: what each event does, and what it drew that it must not.
async function does(world: Shown, event: Event, button: Button): Promise<readonly string[]> {
    if (event === 'old failure') {
        return await oldWrong(world);
    }
    if (event === 'restart') {
        return await restarts(world);
    }
    if (event === 'answer') {
        return endedWrong(world, { answer: 'new' }, { isUnread: false, value: 'new' });
    }
    return event === 'failure'
        ? endedWrong(world, failing('ports.unread'), FAILED)
        : pressedWrong(world, button);
}

// value: the same window once the engine cut its first read at 30 s.
async function cut(): Promise<Shown> {
    const world = shown();
    await Promise.resolve();
    world.timer.pass(30_000);
    world.open()[0]?.tell(line(failing(refusals.readTimeout)));
    return world;
}

/** Plays one order after a first read cut at 30 s, then lets the read still open answer: what was drawn wrongly. */
export async function played(order: readonly Event[], button: Button): Promise<readonly string[]> {
    const world = await cut();
    const wrong: string[] = [];
    for (const event of order) {
        world.timer.pass(1);
        wrong.push(...(await does(world, event, button)));
        await Promise.resolve();
    }
    if (world.open().length === 0 && world.on.isPressed && world.on.last?.kind === 'waiting') {
        wrong.push('waits for no read');
    }
    wrong.push(...endedWrong(world, { answer: 'end' }, { isUnread: false, value: 'end' }));
    return wrong.map((one) => `${button}, ${order.join(', ')}: ${one}`);
}

/** What is drawn, and how many reads are open, when the old failure comes before and during the next try of a cut read. */
export async function resumed(): Promise<readonly [asked: number, end: Standing]> {
    const { began, fails, on, open, timer } = await cut();
    await fails(began);
    timer.pass(5000);
    const asked = open().length;
    await fails(began);
    open()[0]?.tell(line({ answer: 'end' }));
    return [asked, standingOf(on.last)];
}

/** What is drawn when a call pressed answers after the watch told a failure read since that press. */
export async function outdone(): Promise<Standing> {
    const { fails, offers, on, open, timer } = await cut();
    offers.page?.();
    timer.pass(300);
    await fails(timeOf(timer) - 100);
    open()[0]?.tell(line({ answer: 'before' }));
    return standingOf(on.last);
}
