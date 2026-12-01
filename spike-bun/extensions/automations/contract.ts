import { text } from '../../core/extension/extension.js';
import type { Declaration, Mode } from '../../core/extension/extension.js';

export type Automation = {
    app: string;
    exit: number;
    group: string;
    label: string;
    pid: number;
    run: string;
};

export type Folded = { group: string; jobs: number };

// value: the jobs a machine's job manager holds for its user, as they were read: failing first, then the orphans,
// then Spwn's own, then the ones of an app Spwn knows, then the rest, each group by label. Without `--all`, only the
// failing and the orphans are said whole: every other group is folded to its count.
export type Automations = { machine: string; automations: Automation[]; folded: Folded[] };

export type Removed = { machine: string; label: string };

export const NoJobManager: Mode = {
    code: 'automations.no-job-manager',
    repair: 'list the automations of a Mac',
    type: 'refused',
    when: "the machine has no `launchctl`: only a Mac's jobs are read yet",
};

export const Unreadable: Mode = {
    code: 'automations.unreadable',
    repair: 'check that the machine is running, then run it again',
    type: 'failed',
    when: "the job manager did not say its jobs as a Mac's says them",
};

export const NotYours: Mode = {
    code: 'automations.not-yours',
    repair: 'read the label in `automations list`; for a job of the whole system, run it yourself in a terminal: `sudo launchctl bootout system/<label>`, then delete its file under /Library',
    type: 'refused',
    when: "no job of that label runs for the machine's user: a job of the whole system is removed by its administrator, and Spwn never runs sudo for it",
};

export const SpwnsOwn: Mode = {
    code: 'automations.spwns-own',
    repair: 'quit Spwn to end it, or uninstall Spwn to remove it',
    type: 'refused',
    when: "the job is Spwn's own, which Spwn starts and ends itself",
};

export const Released: Mode = {
    code: 'automations.released',
    repair: 'end or remove it from the released Spwn, which runs it until Spwn Next replaces it on this Mac',
    type: 'refused',
    when: 'the job is still run by the released Spwn',
};

export const Outside: Mode = {
    code: 'automations.outside',
    repair: "for a job of every user, run it yourself in a terminal: `sudo launchctl bootout gui/$(id -u)/<label>`, then `sudo rm /Library/LaunchAgents/<label>.plist`; a link, or a file that is not there, is yours to look at; on a guest, the job lives outside the user's folder, and its admin removes it on that machine, never by `sudo rm` from here",
    type: 'refused',
    when: "the job's file is no plain file of one name right in the user's `~/Library/LaunchAgents`: a job of every user, from `/Library/LaunchAgents`, a file that is a link or in a linked folder, or no file at all; nothing was stopped or deleted",
};

export const NotRemoved: Mode = {
    code: 'automations.not-removed',
    repair: 'run it again; `automations list` says whether the job is still there',
    type: 'failed',
    when: 'the job manager did not take the job out, or its file could not be deleted',
};

export const List: Declaration<Automations> = {
    errors: [NoJobManager, Unreadable],
    example: 'automations list this-mac --all',
    inputs: [{ help: 'unfold every group', name: 'all', switch: true }],
    name: 'automations.list',
    summary:
        "List the jobs that run by themselves on a machine: failing first, then orphans, then Spwn's own, known apps', unknown.",
};

export const Remove: Declaration<Removed> = {
    confirm: (input) =>
        `the job ${text(input, 'label')}, which stops and no longer starts by itself`,
    errors: [NotYours, SpwnsOwn, Released, Outside, NoJobManager, Unreadable, NotRemoved],
    example: 'automations remove this-mac com.example.sync --confirm com.example.sync',
    inputs: [
        {
            argument: true,
            help: 'the label of the job, as automations list names it',
            name: 'label',
        },
    ],
    name: 'automations.remove',
    names: 'label',
    summary: "Remove a job of the machine's user: stop it, then delete its file.",
};
