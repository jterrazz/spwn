import { defineProgram } from '../../define.ts';
import { asRoot, said, unproven } from '../../program.ts';
import type { Respond } from '../../program.ts';

const unlocked =
    'E: Could not open lock file /var/lib/dpkg/lock-frontend - open (13: Permission denied)\n' +
    'E: Unable to acquire the dpkg frontend lock (/var/lib/dpkg/lock-frontend), are you root?\n';

const refused: Respond = (state) => [said({ exit: 100, stderr: unlocked }), state];

const installed: Respond = (state, words) => {
    const named = words.name ?? '';
    if (named in state.packages && !state.upgradable.includes(named)) {
        return [said({}), state];
    }
    return [unproven, state];
};

// value: `apt-get install`, the way of the store's `apt` methods, as far as a case has said what it answers: run as the
// machine's user, it is refused before it reads what it is asked for, since the lock of dpkg is root's, and nothing
// changes; run as root, a package the system holds at its archive's newest is installed already, and it says nothing.
// An install as root of a package the system does not hold, or holds an older version of, is unproven: its streams
// carry dpkg's progress, which no case can say, and a name its archive lacks needs the archive in the state. It reads
// nothing of a machine; what the packages are is read by `dpkg-query`.

export const program = defineProgram({
    claims: [
        { respond: refused, shape: 'install -y -qq <name>' },
        { respond: installed, as: asRoot, shape: 'install -y -qq <name>' },
    ],
    program: 'apt-get',
});
