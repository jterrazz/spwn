import { markedMachine } from '@spwn/core/extension/display';
import { useState } from 'react';
import type { ReactElement } from 'react';

import type { JournalEntry } from '../../../../application/fleet/model.ts';
import { capital, dur, hm, serviceName, stamp } from '../../../../application/fleet/said.ts';
import { lackedSaid } from '../../../../application/fleet/scoped.ts';
import { sentenced } from './worded.tsx';

// value: each call the journal keeps, in words: done, not done, on what, and how its machine is said after it. With no
// value: such word the machine is the object, and with an empty one no machine is said.
export const ACTIONS: Readonly<Record<string, readonly [string, string, string, string?]>> = {
    'accounts.sign-in': ['Signed in to', 'sign in to', 'an account', 'on'],
    'accounts.sign-out': ['Signed out of', 'sign out of', 'an account', 'on'],
    'automations.remove': ['Removed', 'remove', 'a job', 'from'],
    'awake.keep': ['Kept awake', 'keep awake', 'a computer'],
    'awake.off': ['Ended', 'end', 'the keep-awake', 'of'],
    'devices.forget': ['Forgot', 'forget', 'a device', ''],
    'devices.link': ['Linked', 'link', 'a device', ''],
    'devices.pair': ['Let in', 'let in', 'a device', ''],
    'engine.quit': ['Stopped', 'stop', 'the engine', 'on'],
    'engine.restart': ['Restarted', 'restart', 'the engine', 'on'],
    'engine.uninstall': ['Uninstalled', 'uninstall', 'Spwn', 'from'],
    'extensions.off': ['Turned off', 'turn off', 'an extension', 'for'],
    'extensions.on': ['Turned on', 'turn on', 'an extension', 'for'],
    'extensions.unset': ['Took back', 'take back', 'the choice of an extension', 'for'],
    'images.build': ['Built', 'build', 'a system image', ''],
    'images.delete': ['Deleted', 'delete', 'a system image', ''],
    'images.update': ['Updated', 'update', 'a system image', ''],
    'library.change': ['Changed', 'change', 'a file of the Library', ''],
    'library.copy': ['Copied', 'copy', 'a Machinefile', ''],
    'library.new': ['Created', 'create', 'a Machinefile', ''],
    'machinefile.apply': ['Applied', 'apply', 'a Machinefile', 'on'],
    'machinefile.follow': ['Started following', 'start following', 'a Machinefile', 'on'],
    'machinefile.unfollow': ['Stopped following', 'stop following', 'a Machinefile', 'on'],
    'machinefile.update': ['Updated', 'update', 'a Machinefile', 'on'],
    'machines.cleanup': ['Cleaned up', 'finish cleaning up', 'the throwaway machines', ''],
    'machines.cp': ['Copied', 'copy', 'files', 'on'],
    'machines.create': ['Created', 'create', 'a machine'],
    'machines.delete': ['Deleted', 'delete', 'a machine'],
    'machines.edit': ['Changed', 'change', 'a machine'],
    'machines.keep': ['Kept', 'keep', 'a machine'],
    'machines.rebuild': ['Rebuilt', 'rebuild', 'a machine'],
    'machines.restart': ['Restarted', 'restart', 'a machine'],
    'machines.start': ['Started', 'start', 'a machine'],
    'machines.stop': ['Stopped', 'stop', 'a machine'],
    'memory.reset': ['Emptied', 'empty', 'what Spwn can fill again', 'on'],
    'needs.fix': ['Fixed', 'fix', 'what needed you', 'on'],
    'operations.cancel': ['Cancelled', 'cancel', 'an action', 'on'],
    'plugins.install': ['Installed', 'install', 'a plugin', 'on'],
    'plugins.move': ['Changed', 'change', 'how a plugin is installed', 'on'],
    'plugins.remove': ['Removed', 'remove', 'a plugin', 'from'],
    'plugins.update': ['Updated', 'update', 'the plugins', 'on'],
    'ports.declare': ['Declared', 'declare', 'a public port', 'of'],
    'ports.https': ['Changed', 'change', 'the links', 'of'],
    'ports.share': ['Shared', 'share', 'a port', 'of'],
    'ports.undeclare': ['Took back', 'take back', 'the declaration of a port', 'of'],
    'ports.unshare': ['Stopped sharing', 'stop sharing', 'a port', 'of'],
    'rules.choose': ['Changed', 'change', 'a rule', 'for'],
    'rules.disable': ['Turned off', 'turn off', 'a rule', 'for'],
    'rules.enable': ['Turned on', 'turn on', 'a rule', 'for'],
    'servers.disable': ['Stopped keeping', 'stop keeping', 'a server', 'on'],
    'servers.enable': ['Made', 'make', 'a server', 'of'],
    'settings.set': ['Changed', 'change', 'a setting', 'on'],
    'settings.unset': ['Took back', 'take back', 'a setting', 'from'],
    'setup.init': ['Set up', 'set up', 'Spwn', 'on'],
    'sources.add': ['Started following', 'start following', 'a shared source', ''],
    'sources.open': ['Opened', 'open', 'a folder', ''],
    'sources.remove': ['Closed', 'close', 'a folder or a shared source', ''],
    'sources.update': ['Updated', 'update', 'a shared source', ''],
    'storage.erase': ['Erased', 'erase', 'what a plugin kept', 'on'],
    'storage.free': ['Freed', 'free', 'disk space', 'on'],
    'storage.move': ['Moved', 'move', 'the folder of a plugin', 'on'],
    'upkeep.set': ['Set', 'set', 'the hour of the nightly upkeep', ''],
    'vault.add': ['Kept', 'keep', 'a secret', ''],
    'vault.grant': ['Approved', 'approve', 'a secret', 'for'],
    'vault.remove': ['Removed', 'remove', 'a secret', ''],
    'vault.revoke': ['Took back', 'take back', 'a secret', 'from'],
};

// invariant: a device or an image may have the name of a machine: a call made on one is no line of that machine.
export const machineIn = ({ where, who }: JournalEntry): string =>
    ACTIONS[who]?.[3] === '' ? '' : where;

// value: the machine that asked an act, by the id it was made under; none when a person or Spwn did.
export const askerIn = ({ asker }: JournalEntry): string | undefined =>
    asker?.creation?.replace(/@[^@]*$/u, '');

// value: the service a sign-in or a sign-out was of, which the engine notes beside the act; none for an old one.
const SERVICE = /^sign-(?:in to|out of) (?<service>.+?)(?: asked for on .*)?$/mu;

// value: what a cancel ended, and where, which the engine notes beside it; none for an old one.
const ENDED = /^cancel of (?<ended>.+)$/mu;

// value: a machine's two names, which the engine notes beside its rename; none for an old one or a resize.
const RENAMED = /^rename of (?<names>.+)$/mu;

const renamedBy = ({ output, who }: JournalEntry): string | undefined =>
    who === 'machines.edit' ? RENAMED.exec(output ?? '')?.groups?.names : undefined;

function endedBy({ output, who }: JournalEntry): string | undefined {
    return who === 'operations.cancel' ? ENDED.exec(output ?? '')?.groups?.ended : undefined;
}

function objectOf(entry: JournalEntry, about: string, preposition: string | undefined): string {
    const subject = subjectOf(entry, about);
    if (entry.where === '' || preposition === '') {
        return subject;
    }
    return preposition === undefined ? entry.where : `${subject} ${preposition} ${entry.where}`;
}

function subjectOf({ output, who }: JournalEntry, subject: string): string {
    const service = who.startsWith('accounts.')
        ? SERVICE.exec(output ?? '')?.groups?.service
        : undefined;
    return service === undefined ? subject : serviceName(service);
}

// value: a machine is kept what it was refused to read too, which no list here says: its call says it.
const unsaid = ({ asker, who }: JournalEntry): readonly [string, string, string, string] =>
    asker === undefined ? ['Completed', 'complete', 'an action', 'on'] : ['Ran', 'run', who, 'on'];

// value: on whose page a line is drawn: `its`, that of the machine that asked the act, which is then not named again.
export type Told = 'all' | 'its';

const lowered = (words: string): string => words.charAt(0).toLowerCase() + words.slice(1);

// invariant: an act a machine asked is said as that machine's, by the name it had then, marked as a machine: one named
// invariant: "you" or "Spwn" never passes for its owner or the app.
export function description(entry: JournalEntry, told: Told = 'all'): string {
    const said = saidOf(entry);
    const { asker } = entry;
    if (asker === undefined) {
        return said;
    }
    const who = asker.name === '' ? 'A machine' : capital(markedMachine(asker.name));
    const own = told === 'its' ? said : `${who} ${lowered(said)}`;
    return asker.needs === undefined
        ? own
        : `${own.replace(/\.$/u, '')}. ${lackedSaid(asker.needs)}`;
}

const timesOf = (entries: readonly JournalEntry[]): number =>
    entries.reduce((sum, { asker }) => sum + (asker?.times ?? 1), 0);

function saidOf(entry: JournalEntry): string {
    const names = renamedBy(entry);
    const [past, verb, about, preposition] =
        names === undefined ? (ACTIONS[entry.who] ?? unsaid(entry)) : ['Renamed', 'rename', names];
    const object = names ?? endedBy(entry) ?? objectOf(entry, about, preposition);
    if (entry.result === 'done') {
        return `${past} ${object}`;
    }
    if (entry.cancelled) {
        return `Cancelled the sign-in to ${object}`;
    }
    const reason = entry.sentence;
    const action = `Could not ${verb} ${object}`;
    if (reason === undefined || reason === '') {
        return action;
    }
    return `${action}. ${sentenced(reason)}`;
}

const detailOf = (entry: JournalEntry): string => {
    const facts = [
        entry.who,
        entry.result,
        entry.what === entry.result ? undefined : entry.what,
        entry.actor,
        entry.asker?.creation,
        entry.asker?.needs,
        entry.asker?.times === undefined ? undefined : `${String(entry.asker.times)} times`,
        entry.rule,
        entry.took === undefined ? undefined : dur(entry.took),
    ];
    return `${facts.filter(Boolean).join(' · ')}${entry.output === undefined ? '' : `\n${entry.output}`}`;
};

// invariant: what an act answered is drawn once its line is opened. An act done again right after the same one is on
// invariant: its line, under the last one, each with its hour.
export function Recorded({
    again = [],
    entry,
    now,
    told = 'all',
}: {
    readonly again?: readonly JournalEntry[];
    readonly entry: JournalEntry;
    readonly now: number;
    readonly told?: Told;
}): ReactElement {
    const [open, setOpen] = useState(false);
    const times = timesOf([entry, ...again]);
    return (
        <details
            className="recorded"
            onToggle={(event) => {
                setOpen(event.currentTarget.open);
            }}
        >
            <summary>
                <time dateTime={new Date(entry.at).toISOString()} title={stamp(entry.at, now)}>
                    {hm(entry.at)}
                </time>
                <span>
                    {description(entry, told)}
                    {times === 1 ? null : <span className="t3">{` · ${String(times)} times`}</span>}
                </span>
                <span className="t3">Details</span>
            </summary>
            {open ? (
                <pre>
                    {again.length === 0
                        ? detailOf(entry)
                        : [entry, ...again]
                              .map((one) => `${hm(one.at)} · ${detailOf(one)}`)
                              .join('\n')}
                </pre>
            ) : null}
        </details>
    );
}
