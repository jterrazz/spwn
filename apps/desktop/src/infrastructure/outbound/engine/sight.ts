import type { Pending } from '../../../application/fleet/read.ts';
import { changeOf } from './changed.ts';
import type { Change } from './changed.ts';
import { request } from './deadline.ts';
import { doubt, isHeld, isLeft, isUnread, named, pressed, tells, told } from './fact.ts';
import type { Fact } from './fact.ts';
import { heardAt } from './fleet/asked.ts';
import { picturing } from './picture.ts';
import { unreadOf } from './unread.ts';
import { breaking } from './watched.ts';
import type { Link, Told } from './watched.ts';

const WATCH = 'facts.watch';
// value: the wait after the engine refused to be watched, which nothing here can mend.
const REFUSED_BREAK = 60_000;

type Stop = () => void;

const nothing = (): undefined => undefined;

// value: the facts of one window and their one watch: its epoch, how it is hung up, and the wait before its next try.
export type Sight = {
    readonly breaks: ReturnType<typeof breaking>;
    readonly facts: Map<string, Fact>;
    readonly link: Link;
    epoch: string | undefined;
    hang: Stop;
    opened: boolean;
    turn: number;
    wait: Stop | undefined;
};

export const shownOf = ({ facts }: Sight): readonly Fact[] =>
    [...facts.values()].filter((one) => one.readers.size > 0);

const againOf = (on: Sight, fact: Fact): Stop =>
    pressed(() => {
        asked(on, fact);
    });

// invariant: a wait is said only while a page that shows the fact says its waits, and one said is always taken back.
function spokenBy(link: Link, fact: Fact): Link {
    const { waits } = link;
    if (waits === undefined) {
        return link;
    }
    return {
        ...link,
        waits: {
            ...waits,
            update: (id, group, read) => {
                if (read === undefined || fact.loud > 0) {
                    waits.update(id, group, read);
                }
            },
        },
    };
}

// invariant: a person who asks again after a failure is told of the wait: only the window's own tries are silent. One
// invariant: press of the request stays one here, whatever it is said with.
function askedAgain(fact: Fact): (read: Pending) => Pending {
    let from: Stop | undefined;
    let press: Stop = nothing;
    return (read) => {
        const { retry } = read;
        if (retry === undefined) {
            return read;
        }
        if (retry !== from) {
            from = retry;
            press = () => {
                if (isUnread(fact)) {
                    doubt(fact, { kind: 'waiting' });
                }
                retry();
            };
        }
        return { ...read, retry: press };
    };
}

// invariant: a try the window makes on its own says no wait over a failure already said, so one that keeps failing
// invariant: never flickers.
function ask(on: Sight, fact: Fact, isActed = false): void {
    const { call, input } = fact.wanted;
    const at = heardAt(on.link);
    const again = againOf(on, fact);
    const offered = askedAgain(fact);
    const isOwn = isActed && (fact.settled || fact.own);
    fact.ask();
    fact.asking = at;
    fact.ask = request(
        spokenBy(on.link, fact),
        { call, input, word: {} },
        (one) => {
            if (one.kind === 'absent') {
                broke(on, one);
                return;
            }
            fact.answered = one.kind === 'answer' ? at : undefined;
            told(fact, one, at, again);
            if (one.kind === 'lost') {
                fact.ask = on.link.timer.after(fact.breaks.after(false), () => {
                    ask(on, fact);
                });
            }
        },
        {
            report: (read) => {
                const isQuiet = isOwn && read.kind === 'waiting' && read.retry === undefined;
                if (read.kind === 'unread' || !isUnread(fact)) {
                    doubt(fact, isQuiet ? undefined : offered(read), isQuiet);
                }
            },
            resumeAfter: () => fact.breaks.after(false),
        },
    );
}

// value: a person asks again: the wait is said, and a watch that waits for its own try goes with it.
function asked(on: Sight, fact: Fact): void {
    doubt(fact, { kind: 'waiting' });
    if (on.wait === undefined) {
        ask(on, fact);
    } else {
        open(on);
    }
}

export function begin(on: Sight, fact: Fact): void {
    // invariant: what is held is drawn before anything is asked, and no call of a watch that ended answers for this one.
    fact.ask();
    if (!isUnread(fact)) {
        doubt(fact);
    }
    if (!isLeft(fact)) {
        ask(on, fact);
    }
}

function heard(on: Sight, change: Change, keys: ReadonlyMap<string, Fact>): void {
    for (const one of change.facts) {
        const fact = keys.get(one.key);
        if (fact !== undefined && !tells(fact, one, heardAt(on.link), againOf(on, fact))) {
            ask(on, fact);
        }
    }
    for (const key of change.gone) {
        const fact = keys.get(key);
        if (fact !== undefined) {
            fact.held = undefined;
            fact.answered = undefined;
            ask(on, fact);
        }
    }
}

function watch(on: Sight): void {
    on.hang();
    const order = shownOf(on);
    const keys = new Map<string, Fact>();
    const want = order.map((fact) => {
        const { call, input } = fact.wanted;
        return JSON.stringify({ call, input, rev: isHeld(fact) ? fact.rev : 0 });
    });
    const epoch = on.epoch === undefined ? {} : { epoch: on.epoch };
    let isMet = false;
    on.hang = request(
        on.link,
        { call: WATCH, input: { ...epoch, want } },
        (one) => {
            broke(on, one);
        },
        {
            accept: (one) => {
                const change = one.kind === 'answer' ? changeOf(one.answer) : undefined;
                if (change === undefined) {
                    return true;
                }
                on.breaks.clear();
                const isOther = change.epoch !== on.epoch;
                if (!isMet) {
                    isMet = true;
                    on.link.meets?.met(on.epoch !== undefined && isOther);
                }
                const whole = change.whole || isOther;
                on.epoch = change.epoch;
                for (const [key, fact] of named({ ...change, whole }, order, on.facts)) {
                    keys.set(key, fact);
                }
                heard(on, change, keys);
                return false;
            },
            quiet: true,
            stream: true,
        },
    );
}

// invariant: the facts that come and go in one turn change the watch once.
export function rewatch(on: Sight): void {
    on.turn += 1;
    const mine = on.turn;
    queueMicrotask(() => {
        if (mine === on.turn && on.opened && on.wait === undefined) {
            watch(on);
        }
    });
}

// invariant: a cut leaves every page as it was, dated, and comes back alone: the watch and what it did not tell are
// invariant: asked again together.
function broke(on: Sight, one: Told): void {
    if (!on.opened || on.wait !== undefined) {
        return;
    }
    on.hang();
    const after =
        one.kind === 'failure' && one.failure.refused === true
            ? REFUSED_BREAK
            : on.breaks.after(one.kind === 'absent');
    on.wait = on.link.timer.after(after, () => {
        open(on);
    });
    for (const fact of shownOf(on)) {
        if (one.kind === 'absent') {
            fact.ask();
        }
        if (one.kind === 'absent' || fact.settled) {
            const said = unreadOf(one, fact.wanted.what);
            doubt(fact, { kind: 'unread', retry: againOf(on, fact), said });
        }
    }
}

export function open(on: Sight): void {
    on.wait?.();
    on.wait = undefined;
    on.opened = true;
    for (const fact of shownOf(on)) {
        begin(on, fact);
    }
    rewatch(on);
}

// value: an act of this window was answered: the fact its words wait for is asked again, and the watch tells the others.
function acted(on: Sight): void {
    if (on.wait !== undefined) {
        open(on);
        return;
    }
    for (const fact of shownOf(on).filter(({ wanted }) => wanted.acted === true)) {
        fact.since = heardAt(on.link);
        ask(on, fact, true);
    }
}

// value: a person asks for it now: what is held is drawn kept until it was read since.
export function anew(on: Sight, fact: Fact): void {
    fact.since = heardAt(on.link);
    asked(on, fact);
}

export function start(on: Sight): Stop {
    const off = on.link.acts?.heard(() => {
        acted(on);
    });
    const kept = picturing(on.link.picture, on.facts);
    open(on);
    return () => {
        off?.();
        kept();
        on.opened = false;
        on.wait?.();
        on.wait = undefined;
        on.hang();
        on.hang = nothing;
        for (const fact of on.facts.values()) {
            fact.ask();
            fact.settled = false;
        }
    };
}

/** The facts of one window, before anybody looks at one. */
export const sightOf = (link: Link): Sight => ({
    breaks: breaking(),
    epoch: undefined,
    facts: new Map(),
    hang: nothing,
    link,
    opened: false,
    turn: 0,
    wait: undefined,
});
