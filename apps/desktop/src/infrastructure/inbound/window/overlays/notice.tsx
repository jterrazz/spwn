import type { ReactElement, RefObject } from 'react';

import type { LibraryEntry } from '../../../../application/fleet/model.ts';
import { servedOf } from '../../../../application/fleet/read.ts';
import type { View } from '../../../../application/fleet/viewed.ts';
import { Sign } from '../pages/library/sign.tsx';
import { headingOf } from '../pages/library/title.ts';
import { Icon } from '../parts/icons.tsx';
import { Over } from './over.tsx';
import type { Spawn } from './spawning.ts';
import { spawnable } from './spawning.ts';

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
        <Over close={close} submit={close}>
            <div
                aria-labelledby="sh-t"
                aria-modal="true"
                className="sheet enter"
                ref={root}
                role="dialog"
                tabIndex={-1}
            >
                <div className="sheader">
                    <h2 id="sh-t">New machine</h2>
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

// value: why nothing can be spawned yet, in words: the Library not read, no creation source, no device that
// value: answers.
export function nothingOf(view: View): string {
    if (view.library.length === 0) {
        return 'Machinefiles have not loaded yet, so there is no Machinefile to spawn from. It is asked again now.';
    }
    if (spawnable(view).length === 0) {
        return 'No image or Machinefile is available to spawn from.';
    }
    return 'No device answers, so there is nowhere to spawn a machine.';
}

export function Head({
    entry,
    says,
}: {
    readonly entry: LibraryEntry;
    readonly says?: string;
}): ReactElement {
    const named = (
        <div style={{ alignItems: 'center', display: 'flex', gap: 'var(--sp2)', minWidth: 0 }}>
            <h2 id="sh-t" title={entry.sentence}>
                {headingOf(entry)}
            </h2>
            {servedOf(entry.proof) === 'preview' ? (
                <span className="chip pv" title="Not proven by a real spawn yet">
                    Preview
                </span>
            ) : null}
        </div>
    );
    return (
        <div className="ph" data-template={headingOf(entry)} style={{ gap: 'var(--sp3)' }}>
            <span className="htile">
                <Sign entry={entry} />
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

const TICKS = (
    <span className="ticks">
        <i />
        <i />
        <i />
        <i />
    </span>
);

// value: what the button does, a download said before it starts.
type Making = { readonly createOnly: boolean; readonly downloads: boolean };

function spawnLabel(spawn: Spawn, { createOnly, downloads }: Making): string {
    const many = `${String(spawn.count)} machines`;
    if ((spawn.batch?.created.length ?? 0) > 0) {
        return `Retry ${spawn.count === 1 ? spawn.name : many}`;
    }
    if (createOnly && spawn.count === 1) {
        return downloads ? 'Download and create' : 'Create only';
    }
    return `${downloads ? 'Download and spawn' : 'Spawn'} ${spawn.count === 1 ? 'it' : many}`;
}

export function Foot({
    close,
    closed,
    createOnly,
    downloads,
    fetches,
    go,
    spawn,
}: {
    readonly close: () => void;
    readonly closed: boolean;
    readonly createOnly: boolean;
    readonly downloads: boolean;
    readonly fetches: boolean;
    readonly go: () => void;
    readonly spawn: Spawn;
}): ReactElement {
    const going = spawn.request !== undefined;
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
                data-spawn={fetches ? 'fetches' : ''}
                disabled={closed}
                onClick={go}
                onKeyDown={(event) => {
                    if (event.repeat) {
                        event.preventDefault();
                    }
                }}
                type="button"
            >
                {going ? (
                    <>{TICKS}Spawning…</>
                ) : (
                    <>
                        <Icon name="plus" /> {spawnLabel(spawn, { createOnly, downloads })}
                    </>
                )}
            </button>
        </div>
    );
}

export function Waiting({
    said,
    wait,
}: {
    readonly said: string | undefined;
    readonly wait: boolean;
}): null | ReactElement {
    return said === undefined ? null : (
        <div
            className={`spawn-refusal ${wait ? 'spawn-wait' : 'warnline'}`}
            id="spawn-reason"
            role="status"
        >
            {said}
        </div>
    );
}

export function Refused({ said }: { readonly said: string | undefined }): null | ReactElement {
    return said === undefined || said === '' ? null : (
        <div className="spawn-refusal warnline">{said}</div>
    );
}
