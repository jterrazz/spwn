import type { Follow, Read } from '../../../application/fleet/read.ts';
import { changeOf } from './changed.ts';
import type { Change } from './changed.ts';
import { request } from './deadline.ts';
import { doubt, factOf, isLeft, isUnread, named, pressed, tells, told } from './fact.ts';
import type { Fact, Wanted } from './fact.ts';
import { heardAt, unreadOf } from './fleet/asked.ts';
import { pictured, picturing } from './picture.ts';
import { whileVisible } from './visible.ts';
import { breaking } from './watched.ts';
import type { Link, Told } from './watched.ts';

const WATCH = 'facts.watch';
// value: the wait after the engine refused to be watched, which nothing here can mend.
export const REFUSED_BREAK = 60_000;

type Stop = () => void;

const nothing = (): undefined => undefined;

// value: the facts of one window and their one watch: its epoch, how it is hung up, and the wait before its next try.
type Sight = {
    readonly breaks: ReturnType<typeof breaking>;
    readonly facts: Map<string, Fact>;
    readonly link: Link;
    epoch: string | undefined;
    hang: Stop;
    opened: boolean;
    turn: number;
    wait: Stop | undefined;
};

const shownOf = ({ facts }: Sight): readonly Fact[] =>
    [...facts.values()].filter((one) => one.readers.size > 0);

const againOf = (on: Sight, fact: Fact): Stop =>
    pressed(() => {
        asked(on, fact);
    });

// invariant: a try the window makes on its own says no wait over a failure already said, so one that keeps failing
// invariant: never flickers.
function ask(on: Sight, fact: Fact, isActed = false): void {
    const { call, input } = fact.wanted;
    const at = heardAt(on.link);
    const again = againOf(on, fact);
    const isOwn = isActed && (fact.settled || fact.own);
    fact.ask();
    fact.asking = at;
    fact.ask = request(
        on.link,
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
                    doubt(fact, isQuiet ? undefined : read, isQuiet);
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

function begin(on: Sight, fact: Fact): void {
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
    const want = order.map(({ held, rev, wanted: { call, input } }) =>
        JSON.stringify({ call, input, rev: held === undefined ? 0 : rev }),
    );
    const epoch = on.epoch === undefined ? {} : { epoch: on.epoch };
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
                const whole = change.whole || change.epoch !== on.epoch;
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
function rewatch(on: Sight): void {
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

function open(on: Sight): void {
    on.wait?.();
    on.wait = undefined;
    on.opened = true;
    for (const fact of shownOf(on)) {
        begin(on, fact);
    }
    rewatch(on);
}

// value: what an answered act changed is read again: every fact it may change.
function acted(on: Sight, name: string | undefined): void {
    if (on.wait !== undefined) {
        open(on);
        return;
    }
    for (const fact of shownOf(on)) {
        const { after } = fact.wanted;
        if (after === 'every' || name === undefined || after.has(name)) {
            fact.since = heardAt(on.link);
            ask(on, fact, true);
        }
    }
}

function start(on: Sight): Stop {
    const off = on.link.acts?.heard((name) => {
        acted(on, name);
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

/**
 * The facts of one window: each is asked for once by its ordinary call, which every wait and notice of the window
 * speaks of, and one watch tells each change of them all from then on, by its revision.
 */
// invariant: only what is on screen is watched, and nothing at all while nobody looks. What was held stays held, so what
// invariant: is shown again draws at once and asks only what changed.
export function factsOf(link: Link): (wanted: Wanted) => Follow<unknown> {
    const facts = new Map<string, Fact>();
    const on: Sight = {
        breaks: breaking(),
        epoch: undefined,
        facts,
        hang: nothing,
        link,
        opened: false,
        turn: 0,
        wait: undefined,
    };
    let close: Stop | undefined;
    // value: the first reader of a fact opens the watch, or widens it.
    function came(fact: Fact): void {
        if (close === undefined) {
            close = whileVisible(link.visibility, () => start(on));
        } else if (on.wait !== undefined) {
            open(on);
        } else if (on.opened) {
            begin(on, fact);
            rewatch(on);
        }
        if (!on.opened) {
            doubt(fact, { kind: 'waiting' });
        }
    }
    function left(fact: Fact): void {
        fact.ask();
        if (shownOf(on).length === 0) {
            close?.();
            close = undefined;
        } else {
            rewatch(on);
        }
    }
    return (wanted) => (hears) => {
        const key = JSON.stringify([wanted.call, wanted.input]);
        const fact =
            facts.get(key) ?? factOf(wanted, pictured(link.picture, wanted.call, heardAt(link)));
        facts.set(key, fact);
        const reader = (read: Read<unknown>): void => {
            hears(read);
        };
        fact.readers.add(reader);
        if (fact.readers.size === 1) {
            fact.now = { kind: 'waiting' };
            fact.settled = false;
            came(fact);
        } else {
            hears(fact.now);
        }
        return () => {
            if (fact.readers.delete(reader) && fact.readers.size === 0) {
                left(fact);
            }
        };
    };
}
