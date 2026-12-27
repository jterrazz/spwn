import type { ReactElement } from 'react';

import type { LibraryEntry } from '../../../../../application/fleet/model.ts';
import { servedOf } from '../../../../../application/fleet/read.ts';
import { Icon } from '../../parts/icons.tsx';
import { identity } from './title.ts';

// invariant: a job that names no icon is told by its initial, never by the screen every other one has.
export function Sign({ entry }: { readonly entry: LibraryEntry | undefined }): ReactElement {
    if (entry === undefined) {
        return <Icon name="cube" />;
    }
    const { icon, title } = identity(entry);
    return entry.kind === 'machinefile' && servedOf(entry.icon) === undefined ? (
        <b aria-hidden="true">{title.charAt(0)}</b>
    ) : (
        <Icon name={icon} />
    );
}
