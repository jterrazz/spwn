import { failed, notFound, refused as refusal } from '../../kernel/failure/failure.ts';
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

export const badSwitches = new Mode({
    code: 'engine.bad-switches',
    repair: 'write under `extensions:` one line per extension, its name then `on` or `off`, as `extensions list` names them',
    type: refusal,
    when: 'what the key `extensions` holds is not each extension of this build by its name, `on` or `off`',
});
