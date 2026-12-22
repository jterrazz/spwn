import type { ReactElement, RefObject } from 'react';

import type { LibraryEntry } from '../../../../application/fleet/model.ts';
import { servedOf } from '../../../../application/fleet/read.ts';
import { Icon } from '../parts/icons.tsx';
import { iconOf } from './listing.tsx';
import { Over } from './over.tsx';
import type { Spawn } from './spawning.ts';
import { spawnLabel } from './spawning.ts';

// value: the sheet when there is nothing left to create.
export function Notice({
    close,
    root,
    message,
}: {
    readonly close: () => void;
    readonly root: RefObject<HTMLDivElement | null>;
    readonly message: string;
}): ReactElement {
    return (
        <Over close={close}>
            <div
                aria-labelledby="sh-t"
                aria-modal="true"
                className="sheet enter"
                ref={root}
                role="dialog"
            >
                <div className="sheader">
                    <h2 id="sh-t">Spawn a computer</h2>
                </div>
                <div className="sbody">
                    <p>{message}</p>
                </div>
                <div className="ft bar">
                    <button className="btn" data-spawn="" onClick={close} type="button">
                        Close
                    </button>
                </div>
            </div>
        </Over>
    );
}

export function Head({
    entry,
    says,
}: {
    readonly entry: LibraryEntry;
    readonly says?: string;
}): ReactElement {
    const words = entry.name.replace(/^@spwn\//u, '').replaceAll('-', ' ');
    const title =
        entry.source === 'spwn' ? words.charAt(0).toUpperCase() + words.slice(1) : entry.name;
    const licence = servedOf(entry.licence);
    const why = `Not proven by a real spawn yet${licence === undefined ? '' : `: needs ${licence.toLowerCase()}`}`;
    const named = (
        <div style={{ alignItems: 'center', display: 'flex', gap: 'var(--sp2)', minWidth: 0 }}>
            <h2 id="sh-t" title={entry.sentence}>
                {title}
            </h2>
            {servedOf(entry.proof) === 'preview' ? (
                <span className="chip pv" title={why}>
                    Preview
                </span>
            ) : null}
        </div>
    );
    return (
        <div className="ph" style={{ gap: 'var(--sp3)' }}>
            <span className="htile">
                <Icon name={iconOf(entry)} />
            </span>
            {says === undefined ? (
                named
            ) : (
                <div style={{ minWidth: 0 }}>
                    {named}
                    <p>{says}</p>
                </div>
            )}
        </div>
    );
}

export function Foot({
    close,
    closed,
    createOnly,
    go,
    spawn,
}: {
    readonly close: () => void;
    readonly closed: boolean;
    readonly createOnly: boolean;
    readonly go: () => void;
    readonly spawn: Spawn;
}): ReactElement {
    const going = spawn.request !== undefined;
    const ticks = (
        <span className="ticks">
            <i />
            <i />
            <i />
            <i />
        </span>
    );
    return (
        <div className="ft bar">
            <button
                aria-describedby={going ? 'spawn-reason' : undefined}
                className="btn"
                disabled={going}
                onClick={close}
                type="button"
            >
                Cancel
            </button>
            <button
                aria-describedby={closed ? 'spawn-reason' : undefined}
                className="btn pri"
                data-spawn=""
                disabled={closed}
                onClick={go}
                type="button"
            >
                {going ? (
                    <>{ticks}Spawning…</>
                ) : (
                    <>
                        <Icon name="plus" />{' '}
                        {createOnly && spawn.count === 1 && (spawn.batch?.created.length ?? 0) === 0
                            ? 'Create only'
                            : spawnLabel(spawn)}
                    </>
                )}
            </button>
        </div>
    );
}
