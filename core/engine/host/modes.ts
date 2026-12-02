import { failed, notFound, refused as refusedType } from '../../kernel/failure/failure.ts';
import { Mode } from '../../kernel/failure/mode.ts';

export const refused = new Mode({
    code: 'extension.refused',
    repair: 'fix what the message names, in the `extension.go` of that extension',
    type: failed,
    when: 'an extension of this build declares what the core cannot hold',
});

export const notGranted = new Mode({
    code: 'extension.not-granted',
    repair: 'add the grant to its `extension.go`, or remove the reach',
    type: failed,
    when: 'an extension reached for what its grants do not declare',
});

export const noMachine = new Mode({
    code: 'extension.no-machine',
    repair: 'run `machines list` to read the names',
    type: notFound,
    when: 'this host has no machine of that name',
});

export const unreachable = new Mode({
    code: 'extension.machine-unreachable',
    repair: 'check that `machines list` shows it running, then run it again',
    type: failed,
    when: 'the machine could not be reached, so nothing was asked of it',
});

export const released = new Mode({
    code: 'extension.released',
    repair: 'do it from the released Spwn; --plan still says what it would do',
    type: refusedType,
    when: 'the machine is still run by the released Spwn, so nothing acts on it before the swap',
});
