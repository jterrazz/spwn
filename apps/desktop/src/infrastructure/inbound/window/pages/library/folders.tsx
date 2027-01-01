import { Dot, RowText, Section } from '@spwn/components/graphite';
import { useId } from 'react';
import type { ReactElement, ReactNode } from 'react';

import { shortOf, titleOf } from '../../../../../application/fleet/folders.ts';
import type { Folder, FolderFile } from '../../../../../application/fleet/gateway.ts';
import type { Call } from '../../../../../application/fleet/model.ts';
import { Worded } from '../../parts/worded.tsx';
import type { Galleried } from './galleried.ts';
import { Grid } from './grid.tsx';
import { troubleOf } from './troubled.ts';

// value: the files of a folder whose name, title or sentence has the words searched.
export const foundIn = (folder: Folder, words: string): readonly FolderFile[] =>
    folder.files.filter(({ name, sentence, title = '' }) =>
        `${name}\n${title}\n${sentence}`.toLowerCase().includes(words.toLowerCase()),
    );

function Said({
    detail,
    title,
    trouble = false,
}: {
    readonly detail: string;
    readonly title: string;
    readonly trouble?: boolean;
}): ReactElement {
    return (
        <div className="row two folder-said" role={trouble ? 'status' : undefined}>
            {trouble ? <Dot tone="bad" /> : null}
            <RowText detail={<Worded said={detail} />} title={title} />
        </div>
    );
}

// value: what is wrong in a folder that is read: each of its own faults, then the first of each file, by its name.
const faultsOf = ({ faults }: Folder, files: readonly FolderFile[]): readonly string[] => [
    ...faults,
    ...files.flatMap((file) => file.faults.slice(0, 1).map((fault) => `${file.name}: ${fault}`)),
];

function Body({
    app,
    every,
    files,
    folder,
}: {
    readonly app: string;
    readonly every: Galleried;
    readonly files: readonly FolderFile[];
    readonly folder: Folder;
}): ReactNode {
    const trouble = troubleOf(folder, app);
    if (trouble !== undefined) {
        return <Said detail={trouble.repair} title={trouble.title} trouble />;
    }
    const ids = new Set(files.map(({ id }) => id));
    return (
        <>
            {faultsOf(folder, files).map((fault) => (
                <p className="folder-fault" key={fault}>
                    <Dot tone="warn" />
                    <span>
                        <Worded said={fault} />
                    </span>
                </p>
            ))}
            {files.length === 0 ? (
                <Said
                    detail="A Machinefile you save here in any editor shows up by itself."
                    title="No Machinefiles here yet"
                />
            ) : (
                <Grid entries={every.entries.filter(({ id }) => ids.has(id))} every={every} />
            )}
        </>
    );
}

// value: where a folder is, short, with the whole path for who points at it or hears it.
function Path({
    folders,
    id,
    path,
}: {
    readonly folders: readonly Folder[];
    readonly id: string;
    readonly path: string;
}): ReactElement {
    return (
        <span className="folder-path" id={id} title={path}>
            <span aria-hidden="true">{shortOf(path, folders)}</span>
            <span className="whole">{path}</span>
        </span>
    );
}

// invariant: a folder is listed under the name it has on the disk with its Machinefiles alone, or with why it lists none and what to do.
// invariant: one the person opened can be closed, whatever its state; their own stays, and so does a shared source.
export function FolderSection({
    act,
    app,
    every,
    files,
    folder,
    folders,
}: {
    readonly act: (call: Call) => void;
    readonly app: string;
    readonly every: Galleried;
    readonly files: readonly FolderFile[];
    readonly folder: Folder;
    readonly folders: readonly Folder[];
}): ReactElement {
    const { name, own, path } = folder;
    const [id, title] = [useId(), titleOf(folder)];
    return (
        <Section
            action={
                own || path === undefined ? undefined : (
                    <button
                        aria-describedby={id}
                        aria-label={`Close folder ${title}`}
                        className="btn sm ghost"
                        onClick={() => {
                            act({ inputs: { name }, name: 'sources.remove' });
                        }}
                        type="button"
                    >
                        Close folder
                    </button>
                )
            }
            bare={files.length > 0}
            description={
                path === undefined ? (
                    'Shared source'
                ) : (
                    <Path folders={folders} id={id} path={path} />
                )
            }
            title={title}
        >
            <Body app={app} every={every} files={files} folder={folder} />
        </Section>
    );
}
