import { byBytes } from '../call/json.ts';
import type { Hello } from './hello.ts';

// value: what one channel is on one link: on; its two marks differ; it is the same on both sides and needs a channel
// that is off; the other build has no such channel; this build has none; a message its mark promised was refused by
// the strict reading, so the mark lied.
export const on = 'on';
export const differs = 'differs';
export const needsOff = 'needs';
export const absentThere = 'absent-there';
export const absentHere = 'absent-here';
export const tripped = 'tripped';

export type State =
    | typeof absentHere
    | typeof absentThere
    | typeof differs
    | typeof needsOff
    | typeof on
    | typeof tripped;

// value: one channel's state; for a channel off since it needs another, `because` names the channel it needs that is
// off.
export type Status = { readonly because: string; readonly channel: string; readonly state: State };

function status(channel: string, state: State, because = ''): Status {
    return { because, channel, state };
}

// value: what two hellos make of a link: refused whole, by what refused it (`spwn`, the hellos' formats, `link`, the
// hello's own mark, or a guard), or open with each channel's state.
export class Verdict {
    readonly channels: readonly Status[];
    readonly refused: string;
    private readonly guards: readonly string[];
    private readonly needs: ReadonlyMap<string, readonly string[]>;

    constructor(verdict: {
        readonly channels: readonly Status[];
        readonly guards: readonly string[];
        readonly needs: ReadonlyMap<string, readonly string[]>;
        readonly refused: string;
    }) {
        this.channels = settled(verdict.channels, verdict.needs);
        this.guards = verdict.guards;
        this.needs = verdict.needs;
        this.refused = verdict.refused;
    }

    open(): boolean {
        return this.refused === '';
    }

    // invariant: a call passes only on a link that is open, on a channel that is on.
    on(channel: string): boolean {
        return (
            this.open() && this.channels.some((one) => one.channel === channel && one.state === on)
        );
    }

    of(channel: string): Status {
        return this.channels.find((one) => one.channel === channel) ?? status(channel, absentHere);
    }

    // invariant: a channel whose mark lied is off from its first refused message, with every channel that needs it, and
    // a guard that lied refuses the link.
    trip(channel: string): Verdict {
        return new Verdict({
            channels: this.channels.map((one) =>
                one.channel === channel ? status(channel, tripped) : one,
            ),
            guards: this.guards,
            needs: this.needs,
            refused: this.guards.includes(channel) && this.refused === '' ? channel : this.refused,
        });
    }

    // value: the verdict as the other build reads the same link: what is absent here is absent there.
    mirrored(): Verdict {
        const flipped: Readonly<Record<string, State>> = {
            [absentHere]: absentThere,
            [absentThere]: absentHere,
        };
        return new Verdict({
            channels: this.channels.map((one) => ({
                ...one,
                state: flipped[one.state] ?? one.state,
            })),
            guards: this.guards,
            needs: this.needs,
            refused: this.refused,
        });
    }
}

// invariant: a channel that is on and needs one that is off is off with it, however far down, until nothing moves.
function settled(
    channels: readonly Status[],
    needs: ReadonlyMap<string, readonly string[]>,
): readonly Status[] {
    const settling = [...channels];
    const stateOf = (channel: string): State =>
        settling.find((one) => one.channel === channel)?.state ?? absentHere;
    for (let changed = true; changed;) {
        changed = false;
        for (const [at, one] of settling.entries()) {
            const needed =
                one.state === on
                    ? (needs.get(one.channel) ?? [])
                          .toSorted(byBytes)
                          .find((name) => stateOf(name) !== on)
                    : undefined;
            if (needed !== undefined) {
                settling[at] = status(one.channel, needsOff, needed);
                changed = true;
            }
        }
    }
    return settling;
}

function union(...lists: readonly (readonly string[])[]): string[] {
    return [...new Set(lists.flat())];
}

// invariant: two hellos are compared the same way from either side: a hello of another format or another link mark
// refuses the link; a guard either side names that differs, or that one side lacks, refuses it; any other channel is
// on when its two marks are equal, off when they differ or one side lacks it, and off with every channel that needs
// an off one, however far down. Nothing is guessed from a build: only the marks are read.
export function compare(here: Hello, there: Hello): Verdict {
    const needs = new Map<string, string[]>();
    for (const side of [here.needs, there.needs]) {
        for (const [channel, needed] of side) {
            needs.set(channel, union(needs.get(channel) ?? [], needed));
        }
    }
    const guards = union(here.guards, there.guards).toSorted(byBytes);
    const channels = union([...here.channels.keys()], [...there.channels.keys()])
        .toSorted(byBytes)
        .map((name) => {
            const mine = here.channels.get(name);
            const theirs = there.channels.get(name);
            if (theirs === undefined) {
                return status(name, absentThere);
            }
            if (mine === undefined) {
                return status(name, absentHere);
            }
            return status(name, mine === theirs ? on : differs);
        });
    let refused = '';
    if (here.spwn !== there.spwn) {
        refused = 'spwn';
    } else if (here.link === there.link) {
        refused =
            guards.find(
                (guard) =>
                    (channels.find((one) => one.channel === guard)?.state ?? absentHere) !== on,
            ) ?? '';
    } else {
        refused = 'link';
    }
    return new Verdict({ channels, guards, needs, refused });
}
