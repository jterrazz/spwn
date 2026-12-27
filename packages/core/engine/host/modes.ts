import { failed, notFound, refused as refusal } from '../../kernel/failure/failure.ts';
import { Mode } from '../../kernel/failure/mode.ts';

export const refused = new Mode({
    code: 'extension.refused',
    repair: 'correct what the message names in `packages/extensions/<domain>/<name>/extension.ts`, where <name> is the extension it names first',
    type: failed,
    when: 'an extension of this build declares what the core cannot hold',
});

export const notGranted = new Mode({
    code: 'extension.not-granted',
    repair: 'write what the message names in `packages/extensions/<domain>/<name>/extension.ts`, where <name> is the extension it names first: a grant under `grants`, a folder under `home`, a history under `histories`, a kind under `kinds`, a plan under `admin`; or take that reach out of the extension. What has to come back to a machine is a job, under `jobs`, with its `every` and its `why`',
    type: failed,
    when: 'an extension reached for what its grants do not declare',
});

export const noMachine = new Mode({
    code: 'extension.no-machine',
    repair: 'run `spwn machines list` to read the names',
    type: notFound,
    when: 'this host has no machine of that name',
});

export const unreachable = new Mode({
    code: 'extension.machine-unreachable',
    repair: 'check that `spwn machines list` shows it running, then run it again',
    type: failed,
    when: 'the machine could not be reached, so nothing was asked of it',
});

export const badSwitches = new Mode({
    code: 'engine.bad-switches',
    repair: 'write under `extensions:` one line per extension, its name then `on` or `off`, as `spwn extensions list` names them',
    type: refusal,
    when: 'what the key `extensions` holds is not each extension of this build by its name, `on` or `off`',
});
