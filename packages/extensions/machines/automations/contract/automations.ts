import { changed, failed, Mode, refused, wire } from '@spwn/core/extension';

// value: one job: its label, its group, the app it belongs to when Spwn knows it, how it runs now, the process it
// runs, none when it waits, and the status its last run exited with.
export const automation = wire.document('', {
    label: wire.text(),
    group: wire.text(),
    app: wire.text(),
    run: wire.text(),
    pid: wire.integer(),
    exit: wire.integer(),
});

// value: a group the list does not unfold, and how many jobs it holds.
export const folded = wire.document('', { group: wire.text(), jobs: wire.integer() });

// value: the jobs a machine's job manager holds for its user, as they were read: failing first, then the orphans,
// whose program is gone, then Spwn's own, then the ones of an app Spwn knows, then the rest, each group by label.
// Without `--all`, only the failing and the orphans are said whole: every other group is folded to its count.
export const automations = wire.document('', {
    machine: wire.text(),
    automations: wire.list(automation),
    folded: wire.list(folded),
});

// value: a job removed: its label, on its machine.
export const removed = wire.document('', { machine: wire.text(), label: wire.text() });

export const noJobManager = new Mode({
    code: 'automations.no-job-manager',
    repair: 'list the automations of a Mac',
    type: refused,
    when: "the machine has no `launchctl`: only a Mac's jobs are read yet",
});

export const machineOff = new Mode({
    code: 'automations.machine-off',
    repair: 'start it with `spwn machines start <machine>`, then run it again',
    type: refused,
    when: 'the machine is stopped, so none of its jobs could be read and nothing changed',
});

export const unreadable = new Mode({
    code: 'automations.unreadable',
    repair: 'check that the machine is running, then run it again',
    type: failed,
    when: "the job manager did not say its jobs as a Mac's says them",
});

export const notYours = new Mode({
    code: 'automations.not-yours',
    repair: 'read the label in `spwn automations list`; for a job of the whole system, run it yourself in a terminal: `sudo launchctl bootout system/<label>`, then delete its file under /Library',
    type: refused,
    when: "no job of that label runs for the machine's user: a job of the whole system is removed by its administrator, and Spwn never runs sudo for it",
});

export const spwnsOwn = new Mode({
    code: 'automations.spwns-own',
    repair: 'quit Spwn to end it, or uninstall Spwn to remove it',
    type: refused,
    when: "the job is Spwn's own, which Spwn starts and ends itself",
});

export const outside = new Mode({
    code: 'automations.outside',
    repair: "for a job of every user, run it yourself in a terminal: `sudo launchctl bootout gui/$(id -u)/<label>`, then `sudo rm /Library/LaunchAgents/<label>.plist`; a link, or a file that is not there, is yours to look at; on a guest, the job lives outside the user's folder, and its admin removes it on that machine, never by `sudo rm` from here",
    type: refused,
    when: "the job's file is no plain file of one name right in the user's `~/Library/LaunchAgents`: a job of every user, from `/Library/LaunchAgents`, a file that is a link or in a linked folder, a file that gives another label or none Spwn can read, or no file at all; nothing was stopped or deleted",
});

export const notRemoved = new Mode({
    code: 'automations.not-removed',
    repair: 'run it again; `spwn automations list` says whether the job is still there',
    type: failed,
    when: 'the job manager did not take the job out, its file could not be deleted, or the file changed since it was read and was left',
});

export const list = {
    answers: automations,
    errors: [noJobManager, machineOff, unreadable],
    example: 'automations list this-mac --all',
    // value: a job starts, fails and is added by the programs of the machine, with no act of Spwn.
    fresh: {
        after: [
            'automations.*',
            'extensions.*',
            'machinefile.*',
            'machines.*',
            'memory.reset',
            'plugins.*',
        ],
        most: 60,
    },
    inputs: { all: { help: 'unfold every group', how: 'switch' } },
    mark: 'reads',
    name: 'automations.list',
    scope: 'never',
    summary:
        "List the jobs that run by themselves on a machine: failing first, then orphans, then Spwn's own, known apps', unknown.",
} as const;

export const remove = {
    answers: removed,
    confirm: (input: { readonly label: string }) => ({
        consequence: `the job ${input.label}, which stops and no longer starts by itself`,
    }),
    errors: [
        notYours,
        spwnsOwn,
        outside,
        noJobManager,
        machineOff,
        unreadable,
        notRemoved,
        changed,
    ],
    example: 'automations remove com.example.sync --on build --confirm com.example.sync',
    inputs: {
        label: { help: 'the label of the job, as automations list names it', how: 'argument' },
    },
    mark: 'plans',
    name: 'automations.remove',
    names: 'label',
    scope: 'never',
    summary: "Remove a job of a guest Mac's user: stop it, then delete its file.",
} as const;
