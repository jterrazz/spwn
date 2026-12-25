import { program } from '../../../../../kernel/configuration/place.ts';
import { ownPassword } from './closing.ts';

// value: why a guest that runs answered only this Mac's key: its automatic session opens with a password that is not
// the account's, as the guest itself read, or nothing seen says why, as after a boot that is slow.
export type Silence = 'stale' | 'unknown';

// value: what the owner of a machine is told by the start that changed its password, and by one its agent never
// answered.
const notes = {
    changed: {
        says: `The public password of its image no longer opens this machine: its user admin has a random one. To set your own, run \`sudo ${ownPassword}\` in a session of it, by`,
    },
    stale: {
        says: `This machine runs, but only its ssh answers: macOS refuses the password its automatic session opens with, as after a change of password made another way. Give that session its password again: run \`sudo ${ownPassword}\` in a session of it, by`,
    },
    unknown: {
        says: 'This machine runs and is locked down, but its agent did not answer within its boot, so only its ssh is known to answer. It may still be starting. If commands do not run in it in a few minutes, stop it and start it. You can enter it by',
    },
};

export function changed(id: string): string {
    return `${notes.changed.says} \`${program} machines ssh ${id}\`.`;
}

export function quiet(id: string, why: Silence): string {
    const by = `\`${program} machines ssh ${id}\``;
    return why === 'stale'
        ? `${notes.stale.says} ${by}, then stop the machine and start it.`
        : `${notes.unknown.says} ${by}.`;
}
