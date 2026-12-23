import type { ReactElement } from 'react';

import type { JournalEntry } from '../../../../application/fleet/model.ts';
import { dur, hm, stamp } from '../../../../application/fleet/said.ts';

const ACTIONS: Readonly<Record<string, readonly [string, string, string, string?]>> = {
    'machines.create': ['Created', 'create', 'a machine'],
    'machines.start': ['Started', 'start', 'a machine'],
    'machines.stop': ['Stopped', 'stop', 'a machine'],
    'machines.delete': ['Deleted', 'delete', 'a machine'],
    'machines.cleanup': ['Cleaned up', 'finish cleaning up', 'the throwaway machines', ''],
    'machines.restart': ['Restarted', 'restart', 'a machine'],
    'machinefile.apply': ['Applied', 'apply', 'a Machinefile', 'on'],
    'plugins.install': ['Installed', 'install', 'a plugin', 'on'],
    'plugins.remove': ['Removed', 'remove', 'a plugin', 'from'],
    'engine.quit': ['Stopped', 'stop', 'the engine', 'on'],
};

export function description(entry: JournalEntry): string {
    const [past, verb, subject, preposition] = ACTIONS[entry.who] ?? [
        'Completed',
        'complete',
        'an action',
        'on',
    ];
    const object =
        entry.where === '' || preposition === ''
            ? subject
            : preposition === undefined
              ? entry.where
              : `${subject} ${preposition} ${entry.where}`;
    if (entry.result === 'done') {
        return `${past} ${object}`;
    }
    const reason = entry.sentence;
    const action = `Could not ${verb} ${object}`;
    if (reason === undefined || reason === '') {
        return action;
    }
    return `${action}. ${reason.charAt(0).toUpperCase()}${reason.slice(1)}${/[.!?]$/u.test(reason) ? '' : '.'}`;
}

export function Recorded({
    entry,
    now,
}: {
    readonly entry: JournalEntry;
    readonly now: number;
}): ReactElement {
    return (
        <details className="recorded">
            <summary>
                <time dateTime={new Date(entry.at).toISOString()} title={stamp(entry.at, now)}>
                    {hm(entry.at)}
                </time>
                <span>{description(entry)}</span>
                <span className="t3">Details</span>
            </summary>
            <pre>
                {[
                    entry.who,
                    entry.result,
                    entry.what === entry.result ? undefined : entry.what,
                    entry.actor,
                    entry.rule,
                    entry.took === undefined ? undefined : dur(entry.took),
                ]
                    .filter(Boolean)
                    .join(' · ')}
                {entry.output === undefined ? '' : `\n${entry.output}`}
            </pre>
        </details>
    );
}
