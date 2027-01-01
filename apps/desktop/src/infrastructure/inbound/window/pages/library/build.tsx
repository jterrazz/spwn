import { Dot } from '@spwn/components/graphite';
import { useEffect, useState } from 'react';
import type { ReactElement, ReactNode } from 'react';

import type { Folder } from '../../../../../application/fleet/gateway.ts';
import type { Call } from '../../../../../application/fleet/model.ts';
import type { Read } from '../../../../../application/fleet/read.ts';
import { Icon } from '../../parts/icons.tsx';
import { usePage } from '../../shell/context.tsx';
import { focusHeading } from '../../shell/holding.ts';
import { DraftShelf } from '../../shell/studio.tsx';
import { Bar } from './bar.tsx';
import { FolderSection, foundIn } from './folders.tsx';
import type { Galleried } from './galleried.ts';
import { Head } from './head.tsx';
import { filterOf } from './shelved.ts';
import { Stated } from './stated.tsx';

type Given = {
    readonly act: (call: Call) => void;
    readonly date: string | undefined;
    // value: the Library as the other tabs draw it, from which a file of a folder takes its card.
    readonly every: Galleried;
    readonly folders: Read<readonly Folder[]>;
    // value: the shared sources whose files are missing below.
    readonly unlisted: ReactNode;
};

// invariant: a press that leaves the page without the button it was made on gives the focus to the heading.
function useKeptFocus(names: string): void {
    useEffect(() => {
        if (document.activeElement === document.body) {
            focusHeading();
        }
    }, [names]);
}

function Listed({
    act,
    app,
    every,
    folders,
}: Pick<Given, 'act' | 'every'> & {
    readonly app: string;
    readonly folders: readonly Folder[];
}): ReactElement {
    const { filter, query } = every;
    const { q } = filterOf(query);
    useKeptFocus(folders.map(({ name }) => name).join('\n'));
    const found = folders.map((folder) => ({ files: foundIn(folder, q), folder }));
    const shown = q === '' ? found : found.filter(({ files }) => files.length > 0);
    return (
        <>
            {q !== '' || folders.some(({ files }) => files.length > 0) ? (
                <Bar chips={false} filter={filter} query={query} />
            ) : null}
            {shown.map(({ files, folder }) => (
                <FolderSection
                    act={act}
                    app={app}
                    every={every}
                    files={files}
                    folder={folder}
                    key={folder.name}
                />
            ))}
            {shown.length === 0 && q !== '' ? (
                <p className="sp-caption" role="status">
                    No Machinefiles match this search.
                </p>
            ) : null}
        </>
    );
}

// value: the button that opens a folder, there where the app has the system's panel, and what the last press came to
// value: when it opened none.
function useOpening(): { readonly button: ReactNode; readonly refused: ReactNode } {
    const { announce, begin, shell } = usePage();
    const [why, refuse] = useState('');
    const openFolder = shell?.openFolder;
    return {
        button:
            openFolder === undefined ? undefined : (
                <button
                    className="btn"
                    onClick={() => {
                        refuse('');
                        begin(async () => {
                            const became = await openFolder();
                            if (became.state === 'opened') {
                                announce(`${became.name} is open`);
                            } else if (became.state === 'refused') {
                                refuse(became.why);
                            }
                        });
                    }}
                    type="button"
                >
                    <Icon name="plus" />
                    Open folder
                </button>
            ),
        refused:
            why === '' ? null : (
                <div className="folder-refused" role="alert">
                    <Dot tone="bad" />
                    <span>{why}</span>
                </div>
            ),
    };
}

// invariant: this page lists the folders the engine reads, as it reads them, and keeps no copy of one: what the person
// invariant: writes in a folder is drawn when the engine says it. The drafts of the window stand apart, under them.
export function Build({ act, date, every, folders, unlisted }: Given): ReactElement {
    const { shell } = usePage();
    const { button, refused } = useOpening();
    return (
        <>
            <Head actions={button} date={date} open={every.open} tab="build" />
            {refused}
            <Stated label="Reading your folders" read={folders}>
                {(value) => (
                    <Listed act={act} app={shell?.app ?? 'Spwn'} every={every} folders={value} />
                )}
            </Stated>
            {unlisted}
            <DraftShelf />
        </>
    );
}
