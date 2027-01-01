import type { Handler, Meta } from '../../../kernel/call/call.ts';
import type { Caller } from '../../../kernel/call/caller.ts';
import { spelledOf } from '../../../kernel/call/spelled.ts';
import { failed, refused } from '../../../kernel/failure/failure.ts';
import { Mode } from '../../../kernel/failure/mode.ts';

// value: what puts the gate before a call a face asks, the outermost of what wraps it, and where the full words of a
// failure go: the log of the Mac.
export type Gated = (
    handler: Handler,
    tell: (meta: Meta, says: string, asker: Caller) => void,
) => Handler;

export const scopeMissing = new Mode({
    code: 'engine.scope-missing',
    repair: 'ask the owner of this Mac to add that scope under `spwn: scopes` in the Machinefile this machine follows, and to apply it',
    type: refused,
    when: 'the machine that asks was not given the scope this needs',
});

// value: the refusal of a call that needs more than the machine that asks was given, by the scope it lacks.
export function missing(call: string, machine: string, needs: string): Error {
    return scopeMissing.of(`${spelledOf(call)}: ${machine} needs ${needs}`);
}

export const macOnly = new Mode({
    code: 'engine.mac-only',
    repair: 'ask the owner to do it on the Mac: no scope opens it to a machine',
    type: refused,
    when: 'this is asked on the Mac only, and never from a machine',
});

export const onItself = new Mode({
    code: 'engine.on-itself',
    repair: 'ask the owner to do it on the Mac',
    type: refused,
    when: 'no machine does this to itself',
});

export const shielded = new Mode({
    code: 'engine.protected',
    repair: 'ask the owner to do it on the Mac: `protected` in its Machinefile keeps it from the other machines',
    type: refused,
    when: 'the owner protected this machine, or nobody can tell now that they did not',
});

export const holdsSecret = new Mode({
    code: 'engine.holds-secret',
    repair: 'ask the owner to do it on the Mac',
    type: refused,
    when: 'the machine holds a secret of the owner, or nobody can tell now that it does not, so only the owner opens it',
});

export const reachesHigher = new Mode({
    code: 'engine.higher-scope',
    repair: 'ask the owner to do it on the Mac',
    type: refused,
    when: 'who reaches into a machine can act with its scopes, and it has more than the one that asks, or nobody can tell now that it does not',
});

export const unknownAsker = new Mode({
    code: 'engine.unknown-asker',
    repair: 'ask the owner to look at this machine on the Mac',
    type: refused,
    when: 'the machine that asks is not one this Mac knows now',
});

// value: a failure whose own words may say what a machine is not told.
export const untoldFailure = new Mode({
    code: 'engine.untold-failure',
    repair: 'ask the owner to read the log of Spwn on the Mac, which says why',
    type: failed,
    when: 'it did not work, and why is said on the Mac alone',
});

// value: every mode of the gate, which reaches the machine that asks as it was written.
export const gateModes: readonly Mode[] = [
    scopeMissing,
    macOnly,
    onItself,
    shielded,
    holdsSecret,
    reachesHigher,
    unknownAsker,
    untoldFailure,
];
