import type { ReactElement } from 'react';

import type { JournalEntry } from '../../../../application/fleet/model.ts';
import { hm, dur, stamp } from '../../../../application/fleet/said.ts';

const ACTIONS: Readonly<Record<string, readonly [string, string, string]>> = {
    'machines.create': ['Created', 'create', 'a machine'],
    'machines.start': ['Started', 'start', 'a machine'],
    'machines.stop': ['Stopped', 'stop', 'a machine'],
    'machines.delete': ['Deleted', 'delete', 'a machine'],
    'machines.restart': ['Restarted', 'restart', 'a machine'],
    'machinefile.apply': ['Applied', 'apply', 'a Machinefile'],
    'plugins.install': ['Installed', 'install', 'a plugin'],
    'plugins.remove': ['Removed', 'remove', 'a plugin'],
    'engine.quit': ['Stopped', 'stop', 'the engine'],
};

export function description(entry: JournalEntry): string {
    const [past, verb, subject] = ACTIONS[entry.who] ?? ['Completed', 'complete', 'an action'];
    const object = entry.where || subject;
    if (entry.result === 'done') return past + ' ' + object;
    const reason =
        entry.sentence ||
        (entry.what === 'machine.bad-machinefile' ? 'Its Machinefile is not valid.' : undefined);
    const failure = entry.result === 'refused' ? 'Permission denied to ' : 'Could not ';
    return failure + verb + ' ' + object + (reason === undefined ? '' : '. ' + reason);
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
                {entry.output === undefined ? '' : '\n' + entry.output}
            </pre>
        </details>
    );
}
