import type { ReactElement } from 'react';
import { useEffect, useState } from 'react';

import type { Composed } from '../../../../application/fleet/composed.ts';
import type { CreationDefaults } from '../../../../application/fleet/gateway.ts';
import type { LibraryEntry } from '../../../../application/fleet/model.ts';
import type { Read } from '../../../../application/fleet/read.ts';
import { givenBy } from '../../../../application/fleet/scoped.ts';
import { Icon } from '../parts/icons.tsx';
import type { Spawning } from './spawn.tsx';

// value: what the file of the sheet gives, as it is read: nothing when it gives none to name, as an image does.
export type Giving = null | Read<Composed>;

const WAITING: Giving = { kind: 'waiting' };

export function useGiving({ composing }: Spawning, { id, kind }: LibraryEntry): Giving {
    const [held, set] = useState<{ readonly file: string; readonly read: Read<Composed> }>();
    const follows = kind === 'machinefile' ? composing : undefined;
    useEffect(
        () =>
            follows?.of(id)((read) => {
                set({ file: id, read });
            }),
        [follows, id],
    );
    if (follows === undefined) {
        return null;
    }
    return held === undefined || held.file !== id ? WAITING : held.read;
}

// value: the image and the size the file of the sheet writes, as the sheet says them.
export function writtenIn(read: Giving): CreationDefaults {
    if (read?.kind !== 'read') {
        return {};
    }
    const { image, size } = read.value;
    const { cpus, disk, memory } = size ?? {};
    return {
        ...(image === undefined ? {} : { image: image.name.replace(/^.*\//u, '') }),
        ...(cpus === undefined ? {} : { cpus: String(cpus) }),
        ...(memory === undefined ? {} : { memory }),
        ...(disk === undefined ? {} : { disk }),
    };
}

// invariant: what a file lets its machines ask of Spwn is named before any of them exists, and the same press gives it.
// invariant: When that press only makes the machine, or a file could not be read, the sheet says so instead.
export function Given({
    later,
    read,
}: {
    readonly later: boolean;
    readonly read: Giving;
}): null | ReactElement {
    if (read === null || read.kind === 'waiting') {
        return null;
    }
    if (read.kind === 'unread') {
        return (
            <p className="hint" role="status">
                Spwn could not read what this file lets its machines do.
            </p>
        );
    }
    const given = givenBy(read.value);
    return given.length === 0 ? null : (
        <div className="giving">
            <h3 id="giving">
                {later ? 'Given once you review and apply the file' : 'This click also gives it'}
            </h3>
            <ul aria-labelledby="giving">
                {given.map(({ detail, title }) => (
                    <li key={title}>
                        <Icon name={title.startsWith('Protected') ? 'lock' : 'key'} />
                        <span>{title}</span>
                        <span className="t3">{detail}</span>
                    </li>
                ))}
            </ul>
        </div>
    );
}
