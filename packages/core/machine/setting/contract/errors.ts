import { field } from '../../../kernel/call/meta.ts';
import { Watched } from '../../../kernel/call/watched.ts';
import { failed, notFound, refused } from '../../../kernel/failure/failure.ts';
import { Mode } from '../../../kernel/failure/mode.ts';

export const unknownSetting = new Mode({
    code: 'settings.unknown-setting',
    repair: 'run `spwn settings levels --on <machine>` to check the available setting names',
    type: notFound,
    when: 'no plugin of the store holds this setting',
});

export const badValue = new Mode({
    code: 'settings.bad-value',
    repair: 'check the allowed values in `spwn library show <plugin>` and match their spelling and case',
    type: refused,
    when: 'the setting does not take this value',
});

export const notSet = new Mode({
    code: 'settings.not-set',
    repair: 'check `spwn settings levels <name> --on <machine>`. If no value is set, there is nothing to remove. To assign one, run `spwn settings set <name> <value> --on <machine>`',
    type: notFound,
    when: 'the setting was never set on this machine',
});

export const notApplied = new Mode({
    code: 'settings.not-applied',
    repair: 'check the failed step on the machine, correct the problem and retry the setting',
    type: failed,
    when: 'a step of the setting did not succeed on the machine, and the value was not kept',
});

// value: a file of the home Spwn cannot manage as it stands, with the way out of what it is, which shows the paths of
// that home as they are.
export class Unmanaged extends Mode {
    override readonly repair: string;

    constructor(repair: string) {
        super({
            code: notApplied.code,
            repair,
            type: notApplied.type,
            when: 'Spwn cannot manage the file as it is, and left it untouched',
        });
        this.repair = repair;
    }
}

export const notHere = new Mode({
    code: 'settings.not-here-yet',
    repair: 'set it on a machine of the fleet',
    type: refused,
    when: "a setting that changes files would change this Mac's, and only a setting of macOS's own, the Dock's or an admin one, changes This Mac",
});

export const adminStep = new Mode({
    code: 'settings.admin-step',
    repair: "set it under `settings:` of the machine's Machinefile and apply it by day, which names each admin step before the one authorization it asks of you",
    type: refused,
    when: "the setting's steps are admin steps, which run only through a Machinefile's plan that names them; nothing was run",
});

export const noHome = new Mode({
    code: 'settings.no-home',
    repair: 'start the machine and check that its user has a home folder, then ask again',
    type: failed,
    when: 'Spwn could not access the home folder on this machine, so it wrote nothing',
});

export const ownersBlock = new Mode({
    code: 'settings.owners-block',
    repair: 'to keep your edit, run `spwn settings unset <name> --on <machine>`: Spwn leaves the block and stops managing it; take the setting out of the Machinefile too. To give it back to Spwn, run the same command, delete the block with its markers, then set it again',
    type: refused,
    when: "a file holds the setting's block as the owner has it: edited since Spwn wrote it, or there with no record of Spwn's; nothing was written",
});

export const deletedBlock = new Mode({
    code: 'settings.deleted-block',
    repair: 'to leave it out, run `spwn settings unset <name> --on <machine>` and take the setting out of the Machinefile. To have it written again, run the same command, then set it again',
    type: refused,
    when: 'a file no longer holds the block Spwn wrote there: the owner took it out, and Spwn does not write it back; nothing was written',
});

export const damaged = new Mode({
    code: 'settings.damaged-block',
    repair: 'open the file on the machine and mend the marker line said, putting back the one that is missing, then ask again. To take the block out instead, delete its lines with its markers, then run `spwn settings unset <name> --on <machine>`: a line left there without markers still works, and a key still signs in',
    type: refused,
    when: "the markers of the setting's block in a file do not pair; nothing was written",
});

export const storeFailed = new Mode({
    code: 'settings.store-failed',
    repair: 'check the settings file for this machine under `.spwn/settings` in the project or `settings` in the app data folder and correct the reported problem',
    type: failed,
    when: 'the settings could not be read or written',
});

export const badLevel = new Mode({
    code: 'setting.bad-level',
    type: refused,
    when: 'the setting or target cannot take this level',
    repair: 'choose a public setting and use --all alone or --with-machines on a device',
});
// value: why a machine is `failed` in the answer of a shared change that found it still waiting; no call is refused by it.
export const stillWaits = new Mode({
    code: 'setting.still-waits',
    type: failed,
    when: 'the machine does not have the shared choice yet, since an earlier change did not reach it, and asking again applies nothing',
    repair: 'run `spwn settings refresh <name> --on <machine>` while watching its result',
});
export const levelUnwatched = new Watched(
    {
        code: 'setting.level-unwatched',
        type: refused,
        when: 'a level change or a paired settings set requires a watched run',
        repair: 'run the change while watching its result',
    },
    (name, raw) =>
        name === 'settings.set' ||
        name === 'settings.refresh' ||
        field(raw, 'all') === 'true' ||
        field(raw, 'with-machines') === 'true',
);
