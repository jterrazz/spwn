import type { ReactElement } from 'react';

import type { LibraryEntry } from '../../../../application/fleet/model.ts';
import { servedOf } from '../../../../application/fleet/read.ts';
import type { View } from '../../../../application/fleet/viewed.ts';
import { Icon } from '../parts/icons.tsx';
import type { IconName } from '../parts/icons.tsx';
import type { PlanLine } from './spawning.ts';
import { fitOf, jobName, spawnable } from './spawning.ts';

// value: the icons a Machinefile may name; one the parts do not know is drawn as the plain cube.
const ICONS: readonly IconName[] = [
    'bug',
    'calc',
    'chart',
    'code',
    'film',
    'headset',
    'pen',
    'scale',
    'search',
    'server',
    'servercog',
    'telescope',
    'term',
    'usersearch',
    'wrench',
];

export function iconOf(entry: LibraryEntry): IconName {
    const icon = servedOf(entry.icon);
    return ICONS.find((one) => one === icon) ?? 'cube';
}

export function Plan({ lines }: { readonly lines: readonly PlanLine[] }): ReactElement {
    return (
        <div className="plan">
            {lines.map((line) => (
                <details key={line.title}>
                    <summary>
                        <Icon name="chev" />
                        {line.title}
                    </summary>
                    <ul>
                        {line.items.map((item) => (
                            <li key={item}>{item}</li>
                        ))}
                    </ul>
                </details>
            ))}
        </div>
    );
}

// value: the label above the first preview and the first of the owner's own Machinefiles.
function capsOf(entries: readonly LibraryEntry[]): ReadonlyMap<string, string> {
    const caps = new Map<string, string>();
    for (const [proof, cap] of [
        ['preview', 'Preview'],
        ['yours', 'Yours'],
    ] as const) {
        const first = entries.find((one) => servedOf(one.proof) === proof);
        if (first !== undefined) {
            caps.set(first.id, cap);
        }
    }
    return caps;
}

function Entry({
    choose,
    entry,
    picked,
    view,
}: {
    readonly choose: (machinefile: string) => void;
    readonly entry: LibraryEntry;
    readonly picked: string;
    readonly view: View;
}): ReactElement {
    const fit = fitOf(view, entry);
    const said = fit === undefined || fit.fits ? undefined : fit.said;
    const preview = servedOf(entry.proof) === 'preview';
    return (
        <button
            aria-label={`${entry.name}${preview ? ', preview' : ''}`}
            aria-selected={entry.id === picked}
            className={said === undefined ? undefined : 'two'}
            onClick={() => {
                choose(entry.id);
            }}
            role="option"
            type="button"
        >
            <Icon name={iconOf(entry)} />
            <span className="tx">
                <b>{jobName(entry)}</b>
                {said === undefined ? null : <span className="no">{said}</span>}
            </span>
        </button>
    );
}

// invariant: the list says "Needs N GB, M GB free" only for a Machinefile that fits on no device (F1 A).
export function Listed({
    choose,
    picked,
    view,
}: {
    readonly choose: (machinefile: string) => void;
    readonly picked: string;
    readonly view: View;
}): ReactElement {
    const entries = spawnable(view);
    const caps = capsOf(entries);
    return (
        <div aria-label="Machinefiles" className="lst" role="listbox">
            {entries.map((entry) => {
                const cap = caps.get(entry.id);
                return (
                    <div key={entry.id} style={{ display: 'contents' }}>
                        {cap === undefined ? null : (
                            <div className="lcap" role="presentation">
                                {cap}
                            </div>
                        )}
                        <Entry choose={choose} entry={entry} picked={picked} view={view} />
                    </div>
                );
            })}
        </div>
    );
}
