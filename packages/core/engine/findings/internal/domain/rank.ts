import { thisMac } from '../../../../extension/machine.ts';
import type { FailureError } from '../../../../kernel/failure/failure.ts';
import { from, silent } from '../../../../kernel/failure/mode.ts';
import { byHand, far as farMode } from '../../contract/findings.ts';
import type { Count, Need } from '../../contract/findings.ts';

export const bad = 'bad';
export const warn = 'warn';

// value: a need before its id is drawn: everything it says, which the id is drawn from.
export type Draft = Omit<Need, 'id'>;

// value: a moment as the owner's clock says it, and its day, which may be another than today.
export function momentOf(at: Date): string {
    const [hours, minutes] = [at.getHours(), at.getMinutes()].map((one) =>
        String(one).padStart(2, '0'),
    );
    const day = at.toLocaleDateString('en', { day: 'numeric', month: 'long' });
    return `${day} at ${hours ?? ''}:${minutes ?? ''}`;
}

function toned(need: Need): number {
    return need.tone === bad ? 0 : 1;
}

function read(need: Need): number {
    return need.unread ? 1 : 0;
}

function far(need: Need): number {
    return need.from === thisMac ? 0 : 1;
}

// invariant: what stops the work ranks first, then what was found, then what could not be read; this Mac's first.
export function ranked(needs: readonly Need[]): readonly Need[] {
    return needs.toSorted((a, b) => toned(a) - toned(b) || read(a) - read(b) || far(a) - far(b));
}

// invariant: every machine that is there is counted, in the order it was listed, a machine that needs nothing too,
// with what this Mac read of it alone: a machine another Mac reported under the same name is that Mac's.
export function counted(machines: readonly string[], needs: readonly Need[]): readonly Count[] {
    return machines.map((machine) => ({
        machine,
        needs: needs.filter((need) => need.from === thisMac && need.machine === machine).length,
    }));
}

// value: a need written in the order the wire writes its keys, its call left out when it carries none.
export function written(draft: Draft, id: string): Need {
    return {
        id,
        from: draft.from,
        machine: draft.machine,
        check: draft.check,
        tone: draft.tone,
        says: draft.says,
        repair: draft.repair,
        ...(draft.fix === undefined ? {} : { fix: draft.fix }),
        unread: draft.unread,
        cleared: draft.cleared,
    };
}

// invariant: the id is drawn from the Mac, the machine, the check and the words alone: the same thing keeps its id.
export function basis(draft: Draft): string {
    return [draft.from, draft.machine, draft.check, draft.says].join('\u0000');
}

// invariant: what a check found on this Mac or one of its machines is a need read here, of the tone `warn`: a check
// says what is wrong and its repair in words, and carries no call.
export function found(machine: string, check: string, says: string, repair: string): Draft {
    return {
        check,
        cleared: false,
        from: thisMac,
        machine,
        repair,
        says,
        tone: warn,
        unread: false,
    };
}

// invariant: a check that cannot be read is itself a need of its machine: it never fails the list, and never hides
// what the other checks found.
// invariant: a check unread says why in the words of its failure's mode, but a machine whose agent is silent, which
// says since when, in the words of its subject. One that was read before says since when it was not, always the same date
// while it fails, so it stays one need.
export function unread(machine: string, check: string, cause: unknown, since?: Date): Draft {
    const failure = from(cause);
    const why =
        failure.mode.code === silent.code
            ? failure.subject.replace(`${machine}: `, '')
            : failure.mode.when;
    return {
        check,
        cleared: false,
        from: thisMac,
        machine,
        repair: 'list what needs you again, and report the check if it stays unread',
        says:
            since === undefined
                ? `this check could not be read: ${why}`
                : `not checked since ${momentOf(since)}: ${why}`,
        tone: warn,
        unread: true,
    };
}

// invariant: what another Mac could not be asked is a need of that Mac, never a silence: the needs it holds are not
// known, and the list says so.
export function unasked(mac: string, cause: unknown): Draft {
    return {
        check: 'reported',
        cleared: false,
        from: mac,
        machine: mac,
        repair: `list what needs you again once ${mac} answers`,
        says: `what ${mac} needs could not be read: ${from(cause).mode.when}`,
        tone: warn,
        unread: true,
    };
}

// value: the name of a machine, as a machine is named.
const machined = /^[a-z0-9][a-z0-9-]{0,62}$/u;

// invariant: a word another Mac gave is said as one line of printable letters: every control character, the escape
// that opens a terminal sequence and every line break included, becomes one space, and the spaces at its ends go.
function plain(said: string): string {
    return Array.from(said, (letter) =>
        /^[\p{L}\p{M}\p{N}\p{P}\p{S} ]$/u.test(letter) ? letter : ' ',
    )
        .join('')
        .trim();
}

// invariant: a need another Mac reported is that Mac's, whatever it claims: it is read from that Mac, a need it says
// is about "This Mac", about the reporter by this Mac's name of it, or about no machine is about the reporter itself,
// its tone is `bad` or else `warn`, its words keep no control character and no line of their own, and it never
// carries a call, so nothing of it can run on this Mac whatever the reporter put in its place. Its machine is
// addressed by the reporter and its name, so a name another Mac has too, this one's included, is the reporter's own;
// a machine that is no machine's name (a "This Mac" in another case or other letters, a name in capitals or in
// letters that only look alike) or that is another Mac's name is outside the reporter's scope, and the need is
// dropped: none.
export function reported(mac: string, others: readonly string[], need: Need): Draft | undefined {
    let { machine } = need;
    if (machine === '' || machine === thisMac || machine === mac) {
        machine = mac;
    } else if (!machined.test(machine) || others.includes(machine)) {
        return undefined;
    }
    return {
        check: plain(need.check),
        cleared: false,
        from: mac,
        machine,
        repair: plain(need.repair),
        says: plain(need.says),
        tone: need.tone === bad ? bad : warn,
        unread: need.unread,
    };
}

// invariant: what another Mac said of a machine outside its scope is dropped and counted, in one need of that Mac
// that names none of what it said and carries no call, so the count is seen and nothing it named reaches this Mac.
export function dropped(mac: string, count: number): Draft {
    return {
        check: 'reported',
        cleared: false,
        from: mac,
        machine: mac,
        repair: `look at what runs on ${mac}: Spwn reports the needs of its own machines alone`,
        says: `${mac} reported ${String(count)} ${count === 1 ? 'need' : 'needs'} about a machine that is not its own, and they are not listed`,
        tone: warn,
        unread: false,
    };
}

// invariant: what the journal lost is said apart from the act, which ended as its own answer said: the words never ask
// for it to be run again.
export function unwritten(name: string, done: boolean, times: number): Draft {
    return found(
        thisMac,
        'journal',
        `${name} ${done ? 'finished' : 'ended with a failure'}${times === 1 ? '' : `, ${String(times)} times`}, but the journal may hold no line of it`,
        done
            ? 'do not run it again for this: look at what it changed, then clear this need'
            : 'look at what it changed before you run it again, then clear this need',
    );
}

// value: the check of what a device tried through the link.
export const link = 'link';

// invariant: a device that tried what is not its own is one `bad` need of this Mac, said by the name this Mac's book
// gives its key and the count of its frames. It names no call, no command and no path of what the device sent, and
// carries no call, so nothing the device chose reaches the list and nothing of it runs. Its words change with the
// count, so a need cleared is listed again at the next frame.
export function tried(device: string, frames: string): Draft {
    const times = frames === '1' ? 'once' : `${frames} times`;
    return {
        check: link,
        cleared: false,
        from: thisMac,
        machine: thisMac,
        repair: `if ${device} is not a Mac of yours, forget it at this Mac: it reaches nothing from then on`,
        says: `${device} tried ${times} to reach what this Mac answers to itself alone, and nothing it sent ran`,
        tone: bad,
        unread: false,
    };
}

// value: the calls a need may carry, a closed list: the one call the needs brick knows to fix a need on this Mac.
// Any other call is refused, whatever gives it.
export const fixes: readonly string[] = ['permissions.ask'];

// invariant: a need is fixed by a call only when this Mac read it and its call is one of the closed list; anything
// else is refused before anything runs.
export function runnable(need: Need): FailureError | undefined {
    if (need.from !== thisMac) {
        return farMode.of(`${need.id}: read on ${need.from}`);
    }
    if (need.fix === undefined || !fixes.includes(need.fix.call)) {
        return byHand.of(`${need.id}: ${need.repair}`);
    }
    return undefined;
}
