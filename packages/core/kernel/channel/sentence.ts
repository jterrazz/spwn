import { absentHere, absentThere, differs, needsOff, on, tripped } from './compare.ts';
import type { Status, Verdict } from './compare.ts';
import type { Build, Hello } from './hello.ts';
import { olderOf } from './release.ts';

function builtAs(build: Build): string {
    const named = build.version === '' ? 'a build with no version' : build.version;
    return build.commit === '' ? named : `${named} (${build.commit})`;
}

function titled(channel: string): string {
    return channel === '' ? channel : `${channel.charAt(0).toUpperCase()}${channel.slice(1)}`;
}

function listed(names: readonly string[]): string {
    return names.length < 2
        ? names.join('')
        : `${names.slice(0, -1).join(', ')} and ${names.at(-1) ?? ''}`;
}

function are(names: readonly string[]): string {
    return `${listed(names)} ${names.length === 1 ? 'is' : 'are'}`;
}

// value: what the owner does about two builds that part: the older one is named and updated. Two builds with no order
// between them, one version built twice or one built by hand, are each named, and one is installed on both.
function advice(peer: string, here: Build, there: Build): string {
    switch (olderOf(here.version, there.version)) {
        case 'first': {
            return `Update Spwn on this Mac: its ${here.version} is older than the ${there.version} of ${peer}.`;
        }
        case 'second': {
            return `Update Spwn on ${peer}: its ${there.version} is older than the ${here.version} of this Mac.`;
        }
        default: {
            return `Install the same Spwn on both: this Mac has ${builtAs(here)}, ${peer} has ${builtAs(there)}.`;
        }
    }
}

// value: the channels off by a cause of their own, each said with that cause, and those off with one they need.
function parted(peer: string, channels: readonly Status[]): string {
    const names = (states: readonly string[]) =>
        channels.filter((one) => states.includes(one.state)).map((one) => titled(one.channel));
    const lied = names([tripped]);
    const own = channels
        .filter((one) => one.state !== on && one.state !== needsOff)
        .map((one) => titled(one.channel));
    const cause =
        lied.length === 0
            ? ''
            : ` (an answer of ${listed(lied)} was not what that build had announced)`;
    const said = `${peer}: ${are(own)} off between these two Macs${cause}`;
    const withIt = names([needsOff]);
    const them = own.length > 1 ? 'them' : 'it';
    return `${said}${withIt.length > 0 ? `, and ${are(withIt)} off with ${them}` : ''}; everything else works.`;
}

// value: what the owner reads of a link, named by the other computer: the link refused, or each channel off and that
// everything else works, then which of the two Macs has the older Spwn and is to be updated. A channel off since an
// answer of it lied, between two builds that announce the same, advises no update: none is known to repair it.
export function sentence(link: {
    readonly here: Hello;
    readonly peer: string;
    readonly there: Hello;
    readonly verdict: Verdict;
}): string {
    const { here, peer, there, verdict: v } = link;
    const update = advice(peer, here.build, there.build);
    if (v.refused === 'spwn' || v.refused === 'link') {
        return `${peer}: the link is refused, since the two builds do not say hello the same way: nothing passes. ${update}`;
    }
    if (v.refused !== '') {
        return `${peer}: the link is refused, since ${titled(v.refused)} differs between these two Macs: nothing passes. ${update}`;
    }
    if (v.channels.every((one) => one.state === on)) {
        return `${peer}: everything works between these two Macs.`;
    }
    const said = parted(peer, v.channels);
    const builds = new Set<string>([absentHere, absentThere, differs]);
    return v.channels.some((one) => builds.has(one.state)) ? `${said} ${update}` : said;
}
