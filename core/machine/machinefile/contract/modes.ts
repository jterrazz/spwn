import { failed, needsConfirmation, notFound, refused } from '../../../kernel/failure/failure.ts';
import { Mode } from '../../../kernel/failure/mode.ts';

export const noFile = new Mode({
    code: 'machinefile.no-file',
    repair: 'write the file, or name another',
    type: notFound,
    when: 'the project holds no file of that name',
});

export const badFile = new Mode({
    code: 'machinefile.bad-file',
    repair: 'write it as YAML, one top-level key per thing the machine should have',
    type: refused,
    when: 'the file is not a document of keys',
});

export const unreadable = new Mode({
    code: 'machinefile.unreadable',
    repair: "name a plain file of the project by its path below the project's folder, like `machines/lab.yaml`",
    type: refused,
    when: 'the folder of the project does not give the file',
});

export const unknownKey = new Mode({
    code: 'machinefile.unknown-key',
    repair: 'run `machinefile validate <file> --on <machine>` to check the spelling. `extensions list` shows only extension keys and omits core keys such as `settings` and `plugins`',
    type: refused,
    when: 'nothing in this build owns that key, so the whole file is refused and nothing was planned',
});

export const keyRefused = new Mode({
    code: 'machinefile.key-refused',
    repair: 'correct the value using the reported reason, then run `machinefile validate <file> --on <machine>`',
    type: refused,
    when: 'the owner of the key did not accept what the file declares under it',
});

export const invalid = new Mode({
    code: 'machinefile.invalid',
    repair: 'write each key named as its owner reads it, then validate again',
    type: refused,
    when: 'a file cannot be read, names a key nothing owns, or declares under a key what its owner refuses, so a plan of it would be refused',
});

// value: the same refusal with the repair of what caused it, when that is something else than how a key is written.
export class InvalidFor extends Mode {
    override readonly repair: string;

    constructor(repair: string) {
        super(invalid);
        this.repair = repair;
    }
}

export const stepFailed = new Mode({
    code: 'machinefile.step-failed',
    repair: 'read what the step answered, repair it on the machine, then plan again: the plan holds only what is left',
    type: failed,
    when: "a step did not succeed on the machine; the steps of its key after it, and of every key that waits on it, were not run, and every other key's steps were",
});

export const badExtends = new Mode({
    code: 'machinefile.bad-extends',
    repair: 'break any loop and stay within 8 levels and 32 files. For conflicting parents, make the named files agree or remove a conflicting definition or parent',
    type: refused,
    when: 'the Machinefile inheritance chain has a cycle, exceeds its limits or contains conflicting values',
});

export const noKey = new Mode({
    code: 'machinefile.no-key',
    repair: 'omit the key from `spwn machinefile explain`, keeping the same --file and --on options, to see all declared keys',
    type: notFound,
    when: 'the file, and the files it extends, declare nothing under that key',
});

export const waitsOnItself = new Mode({
    code: 'machinefile.waits-on-itself',
    repair: 'this build gives keys that wait on each other: report it, and leave one of the keys of the loop out of the file meanwhile',
    type: failed,
    when: 'keys of the file wait on each other in a loop, so none of them can be planned first, and nothing was planned',
});

export const badPhase = new Mode({
    code: 'machinefile.bad-phase',
    repair: 'name image, boot or apply, or leave --phase out for apply',
    type: refused,
    when: "the phase named is no part of a machine's life",
});

export const badNightly = new Mode({
    code: 'machinefile.bad-nightly',
    repair: 'give --nightly an hour as 03:00, or --no-nightly alone to stop it; for a file that declares update-at, change update-at instead',
    type: refused,
    when: 'the hour of the nightly update was not taken',
});

export const nightRefused = new Mode({
    code: 'machinefile.night-refused',
    repair: 'apply the file yourself with `spwn machinefile apply`, which asks for the rights',
    type: refused,
    when: 'the plan of the night has admin steps, and nobody is there at night to give the rights, so none of its steps ran',
});

export const nightUnpinned = new Mode({
    code: 'machinefile.night-unpinned',
    repair: 'review the shared file, then follow it again with `spwn machinefile follow <file> --on <machine>`, which keeps its hour',
    type: refused,
    when: 'the night added nothing new, since the shared file now reads a source you have not allowed; `spwn machinefile follow` with the same file allows it',
});

export const nightEnded = new Mode({
    code: 'machinefile.night-ended',
    repair: 'nothing to do: `spwn machinefile list --on <machine>` says what it follows now, and when',
    type: refused,
    when: 'you changed what the machine follows, or its hour, while the night worked, so the night stopped there',
});

export const nightWaits = new Mode({
    code: 'machinefile.night-waits',
    repair: 'review the plan and apply it with `spwn machinefile apply --on <machine>`',
    type: refused,
    when: 'new work of a project file waits for a person, since the night applies shared files alone; `spwn machinefile apply` reviews it',
});

export const nightCut = new Mode({
    code: 'machinefile.night-cut',
    repair: 'read what is left with `spwn machinefile plan --on <machine>` by day',
    type: failed,
    when: 'the night was interrupted before it finished; it is tried again once, then left for `spwn machinefile plan` by day',
});

export const applying = new Mode({
    code: 'machinefile.applying',
    repair: 'wait for it to end, then run it again: `spwn machinefile list` says what the night left',
    type: refused,
    when: 'another apply, an update or the night acts on the machine now, and a machine takes one at a time, so nothing was read or run',
});

export const rootRefused = new Mode({
    code: 'machinefile.root-refused',
    repair: 'read the reason, then apply again and give the rights when the plan asks for them, or remove the admin steps from the file',
    type: refused,
    when: 'the plan has admin steps and the rights of an administrator were not given for it, so none of its steps ran',
});

export const rootKept = new Mode({
    code: 'machinefile.root-kept',
    repair: 'give them back yourself with `sudo -k` in a terminal on the machine',
    type: failed,
    when: 'every step ran, but the rights of an administrator given for the plan could not be given back at its end',
});

export const rootUnsupervised = new Mode({
    code: 'machinefile.root-unsupervised',
    repair: 'look for what the step started with `ps -U 0` in a terminal on the machine, end it with `sudo kill`, then plan again: the plan holds only what is left',
    type: failed,
    when: 'the guard of an admin step was killed before it ended what the step started, so some of it may still run as root; no step of the plan ran after it, and the rights were given back',
});

export const followsAnother = new Mode({
    code: 'machinefile.follows-another',
    repair: 'use the followed file or review the new file and its schedule before switching with `spwn machinefile follow <file> --on <machine>`',
    type: refused,
    when: 'the machine follows another file, and only the file it follows is applied to it',
});

export const followsNone = new Mode({
    code: 'machinefile.follows-none',
    repair: 'make it follow one with `spwn machinefile follow <file>`, or name the file',
    type: refused,
    when: 'no file was named, and the machine follows none',
});

export const previewTooLarge = new Mode({
    code: 'machinefile.preview-too-large',
    repair: 'narrow the work with --only or reduce the changes, then request a new preview',
    type: refused,
    when: 'the removal preview is too long to show in full, so nothing ran',
});

export const unseen = new Mode({
    code: 'machinefile.unseen',
    repair: 'read the plan, then apply it with `--seen` and its digest: only that plan runs',
    type: needsConfirmation,
    when: 'nothing ran: the apply names no plan that was read, and here is the plan it would run, after its digest',
});

export const planChanged = new Mode({
    code: 'machinefile.plan-changed',
    repair: 'review a fresh preview on the same machine with the same options. For a normal apply, run `spwn machinefile plan --on <machine>` and use the new digest with --seen if you approve',
    type: refused,
    when: 'the plan is no longer the one you read: the file or the machine changed since, so nothing ran',
});

class UpdateChanged extends Mode {
    override readonly repair =
        'run `spwn machinefile update` again on the same machine and file without --seen to review the update. If you approve it, repeat with --seen <update digest> and --yes';
}

export const updateChanged = new UpdateChanged(planChanged);

export const noRow = new Mode({
    code: 'machinefile.no-row',
    repair: 'list each key with steps in the plan at most once in --only',
    type: refused,
    when: 'the selection names a missing or repeated row',
});

export const needsRow = new Mode({
    code: 'machinefile.needs-row',
    repair: 'include the needed row in --only and read the plan again',
    type: refused,
    when: 'a selected row waits for a step outside the selection',
});

export const noTarget = new Mode({
    code: 'machinefile.no-target',
    repair: 'name a system Spwn makes machines of: `--system ubuntu`, `debian`, `linux` or `macos`',
    type: refused,
    when: 'the preview names a system this build plans for no machine',
});
