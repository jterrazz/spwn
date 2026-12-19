import { byBytes } from '../call/json.ts';
import { diff, says } from '../schema/schema.ts';
import type { Change } from '../schema/schema.ts';
import { absentHere, absentThere, needsOff, on, tripped } from './compare.ts';
import type { Status, Verdict } from './compare.ts';
import type { Build, Hello } from './hello.ts';
import type { Call, Description } from './of.ts';

function builtAs(build: Build): string {
    return build.commit === '' ? build.version : `${build.version} (${build.commit})`;
}

function titled(channel: string): string {
    return channel === '' ? channel : `${channel.charAt(0).toUpperCase()}${channel.slice(1)}`;
}

function are(names: readonly string[]): string {
    return names.length === 1
        ? `${names[0] ?? ''} is`
        : `${names.slice(0, -1).join(', ')} and ${names.at(-1) ?? ''} are`;
}

function side(there: boolean): string {
    return there ? 'there' : 'here';
}

function listed(names: readonly string[]): string {
    return names.length === 0 ? 'nothing' : `\`${names.join('`, `')}\``;
}

// invariant: a change is diffed from here to there, so what is added is there and what is removed is here.
function phrased(name: string, verb: string, c: Change): string {
    const at = c.path === '' ? 'a document' : `\`${c.path}\``;
    const lines: Partial<Record<Change['what'], string>> = {
        form: `\`${name}\` ${verb} ${at} as ${c.is} there, as ${c.was} here`,
        'key-added': `\`${name}\` ${verb} ${at} there, not here`,
        'key-removed': `\`${name}\` ${verb} ${at} here, not there`,
        'made-optional': `\`${name}\` ${verb} ${at} always here, and sometimes there`,
        'made-required': `\`${name}\` ${verb} ${at} always there, and sometimes here`,
        'variant-added': `\`${name}\` ${verb} ${at} as the variant \`${c.is}\` there, not here`,
        'variant-removed': `\`${name}\` ${verb} ${at} as the variant \`${c.was}\` here, not there`,
        'word-added': `\`${name}\` ${verb} ${at} with the word \`${c.is}\` there, not here`,
        'word-removed': `\`${name}\` ${verb} ${at} with the word \`${c.was}\` here, not there`,
    };
    return lines[c.what] ?? `\`${name}\` ${verb} ${at} otherwise there: ${says(c)}`;
}

function called(here: Call, there: Call): string {
    const added = there.fails.find((code) => !here.fails.includes(code));
    if (added !== undefined) {
        return `\`${here.name}\` fails with \`${added}\` there, not here`;
    }
    const removed = here.fails.find((code) => !there.fails.includes(code));
    if (removed !== undefined) {
        return `\`${here.name}\` fails with \`${removed}\` here, not there`;
    }
    if (here.confirms !== there.confirms) {
        return `\`${here.name}\` asks before it runs ${side(there.confirms)}, not ${side(here.confirms)}`;
    }
    if (here.watches !== there.watches) {
        return `\`${here.name}\` answers at each change ${side(there.watches)}, not ${side(here.watches)}`;
    }
    for (const [verb, mine, theirs] of [
        ['reads', here.reads, there.reads],
        ['answers', here.answers, there.answers],
    ] as const) {
        const [first] = diff(mine, theirs);
        if (first !== undefined) {
            return phrased(here.name, verb, first);
        }
    }
    return '';
}

function differs(here: Description, there: Description): string {
    const same =
        here.needs.length === there.needs.length &&
        here.needs.every((name, at) => name === there.needs[at]);
    if (!same) {
        return `it needs ${listed(there.needs)} there, ${listed(here.needs)} here`;
    }
    if (here.guard !== there.guard) {
        return `it guards the link ${side(there.guard)}, not ${side(here.guard)}`;
    }
    const names = [...new Set([...here.calls, ...there.calls].map((one) => one.name))].toSorted(
        byBytes,
    );
    for (const name of names) {
        const mine = here.calls.find((one) => one.name === name);
        const theirs = there.calls.find((one) => one.name === name);
        if (mine === undefined) {
            return `\`${name}\` is there, not here`;
        }
        if (theirs === undefined) {
            return `\`${name}\` is here, not there`;
        }
        const said = called(mine, theirs);
        if (said !== '') {
            return said;
        }
    }
    return '';
}

// invariant: the place a channel differs is said of what each side holds: a field said to be there is in the other
// build's description and not in this one, and the reverse for here.
function place(
    s: Status,
    mine: ReadonlyMap<string, Description>,
    theirs: ReadonlyMap<string, Description>,
): string {
    switch (s.state) {
        case absentThere: {
            return 'it is not in that build';
        }
        case absentHere: {
            return 'it is not in this build';
        }
        case tripped: {
            return 'a message of it was not the document its mark promised';
        }
        default: {
            const here = mine.get(s.channel);
            const other = theirs.get(s.channel);
            if (here === undefined || other === undefined) {
                return 'its description there is not read yet';
            }
            const said = differs(here, other);
            return said === '' ? 'its two descriptions are the same, and its marks differ' : said;
        }
    }
}

// value: what the owner reads of a link, named by the other computer: the link refused and why, or each channel off
// with the first place its two descriptions differ, then that everything else works. A description the other build
// has not sent yet leaves its channel said off with no place.
export function sentence(link: {
    readonly here: Hello;
    readonly mine: ReadonlyMap<string, Description>;
    readonly peer: string;
    readonly theirs: ReadonlyMap<string, Description>;
    readonly there: Hello;
    readonly verdict: Verdict;
}): string {
    const { here, mine, peer, theirs, there, verdict: v } = link;
    const builds = `Spwn ${builtAs(there.build)} there, ${builtAs(here.build)} here`;
    if (v.refused === 'spwn' || v.refused === 'link') {
        return `${peer}: the link is refused: the two builds do not say hello the same way (${builds}); nothing passes until both run the same build.`;
    }
    if (v.refused !== '') {
        const guard = titled(v.refused);
        return `${peer}: the link is refused: ${guard} differs between these two Macs (${place(v.of(v.refused), mine, theirs)}); nothing passes until both run the same ${guard}.`;
    }
    const off = v.channels.filter((s) => s.state !== on && s.state !== needsOff);
    const offWith = v.channels.filter((s) => s.state === needsOff).map((s) => titled(s.channel));
    if (off.length === 0 && offWith.length === 0) {
        return `${peer}: everything works between these two Macs.`;
    }
    const places = off.map((s) =>
        off.length > 1 ? `${titled(s.channel)}: ${place(s, mine, theirs)}` : place(s, mine, theirs),
    );
    const said = `${peer}: ${are(off.map((s) => titled(s.channel)))} off between these two Macs (${places.join('; ')})`;
    const them = off.length > 1 ? 'them' : 'it';
    const withIt = offWith.length > 0 ? `, and ${are(offWith)} off with ${them}` : '';
    return `${said}${withIt}; everything else works.`;
}
