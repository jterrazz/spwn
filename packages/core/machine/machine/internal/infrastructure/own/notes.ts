import { program } from '../../../../../kernel/configuration/place.ts';
import { ownPassword } from './closing.ts';
import { words } from './said.ts';

// value: why a guest that runs answered only this Mac's key: its automatic session opens with a password that is not
// the account's, as the guest itself read, or nothing seen says why, as after a boot that is slow.
export type Silence = 'stale' | 'unknown';

// value: what the owner of a machine is told by the start that changed its password, and by one its agent never
// answered.
const notes = {
    changed: {
        says: `The public password of its image no longer opens this machine: its user admin has a random one. To set your own, run \`sudo ${ownPassword}\` in a session of it, by`,
    },
    own: { says: 'run `sudo passwd admin` in a session of it, by' },
    stale: {
        says: `This machine runs, but only its ssh answers: macOS refuses the password its automatic session opens with, as after a change of password made another way. Give that session its password again: run \`sudo ${ownPassword}\` in a session of it, by`,
    },
    unknown: {
        says: 'This machine runs and is locked down, but its agent did not answer within its boot, so only its ssh is known to answer. It may still be starting. If commands do not run in it in a few minutes, stop it and start it. You can enter it by',
    },
};

// value: how the owner of a machine running Linux sets a password of their own.
function setting(id: string): string {
    return `${notes.own.says} \`${program} machines ssh ${id}\`.`;
}

// value: the public password of the image, just taken away.
export function closedNow(id: string): string {
    return `The public password of its image no longer opens this machine: this Mac's key does. To set a password of your own, ${setting(id)}`;
}

// value: why nothing can be written in a guest: its disk has no room left, or takes no write at all.
export type Unwritable = 'full' | 'read-only';

const until: Readonly<Record<Unwritable, string>> = {
    full: 'its disk is full. Free some room in it',
    'read-only': 'its disk is read-only. Make it writable again',
};

// value: what the owner does for the closing to be asked again.
function again(id: string): string {
    return `stop it with \`${program} machines stop ${id}\` and start it: Spwn tries again at each start.`;
}

// value: what a program of the machine answered, on one line that a sentence goes on from.
function told(said: string): string {
    return said.replaceAll(/\s+/gu, ' ').replace(/[ .]+$/u, '');
}

// value: the public password of the image, that Spwn could not take away, by the disk or by what the machine said.
export function unclosed(id: string, why: undefined | Unwritable, said: string): string {
    const because =
        why === undefined ? `the machine refused: ${told(said)}. To try again` : until[why];
    return `The public password \`admin\` of its image still opens this machine: Spwn could not take it away, as ${because}, ${why === undefined ? '' : 'then '}${again(id)}`;
}

// value: a machine running macOS whose lockdown could not be written, left where it is safe to.
export function unlockedStill(id: string, why: Unwritable): string {
    return `This machine runs but is not locked down, as ${until[why]}, then ${again(id)} Until then the public password of its image may still open it, so it stays behind this Mac, without its shared folders.`;
}

// value: the same, left open, and why.
export function stillOpen(id: string, why?: unknown): string {
    const left =
        why === undefined
            ? 'Spwn does not know its image, so it left that password as it is.'
            : `Spwn left it, as this Mac's key could not sign in yet, and tries again at the next start: ${words(why)}.`;
    return `The public password \`admin\` still opens this machine. ${left} To set your own, ${setting(id)}`;
}

// value: the same, when the machine does not say.
export function unread(id: string): string {
    return `Nothing says whether the public password of its image still opens this machine. To set a password of your own, ${setting(id)}`;
}

export function changed(id: string): string {
    return `${notes.changed.says} \`${program} machines ssh ${id}\`.`;
}

export function quiet(id: string, why: Silence): string {
    const by = `\`${program} machines ssh ${id}\``;
    return why === 'stale'
        ? `${notes.stale.says} ${by}, then stop the machine and start it.`
        : `${notes.unknown.says} ${by}.`;
}
