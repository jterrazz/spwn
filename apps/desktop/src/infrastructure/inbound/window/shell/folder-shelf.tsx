import { useRef, useState } from 'react';

import { AS_TYPED } from '../parts/typed.ts';
import { usePage } from './context.tsx';
import { Btn, I } from './controls.tsx';
import { useEditor } from './draft-session.ts';
import { useBook } from './draft-window.tsx';
import { useFolder } from './folder-context.tsx';
import { readFolder, validAlias } from './folders.ts';
import type { Folder } from './folders.ts';
import { countLabel, parents } from './selections.ts';

function FolderRows({ files, empty }: { files: Folder['files']; empty: boolean }) {
    const { importFile } = useEditor();
    return (
        <div className="mf-list">
            {files.map((file) => {
                const bases = parents(file.doc);
                return (
                    <button
                        aria-label={`Edit a copy of ${file.name}`}
                        key={file.path}
                        onClick={() => {
                            importFile(file.name, file.source);
                        }}
                        type="button"
                    >
                        <I n="file-code" />
                        <span>
                            <b>{file.name}</b>
                            <small>{file.doc.summary ?? file.path}</small>
                        </span>
                        <span className="mf-base">
                            {bases.length > 0 ? (
                                <>
                                    <I n="git-branch" />
                                    {bases.join(', ')}
                                </>
                            ) : (
                                (file.doc.image?.split('/').pop() ?? 'No image')
                            )}
                        </span>
                        <I n="chevron-right" />
                    </button>
                );
            })}
            {files.length === 0 && (
                <p>
                    {empty
                        ? 'No Machinefiles found. Choose the folder that contains machinefiles/.'
                        : 'No files match this search.'}
                </p>
            )}
        </div>
    );
}

function FolderContents({ folder }: { folder: Folder }) {
    const [filter, search] = useState('');
    const files = folder.files.filter((file) =>
        `${file.path} ${file.doc.summary ?? ''}`
            .toLowerCase()
            .includes(filter.trim().toLowerCase()),
    );
    return (
        <>
            {folder.issues.length > 0 && (
                <details className="mf-issues">
                    <summary>
                        {folder.issues.length}{' '}
                        {folder.issues.length === 1 ? 'file needs' : 'files need'} attention
                    </summary>
                    {folder.issues.map((issue) => (
                        <p key={issue.path}>
                            <b>{issue.path}</b> {issue.detail}
                        </p>
                    ))}
                </details>
            )}
            {folder.files.length > 5 && (
                <input
                    {...AS_TYPED}
                    aria-label="Filter folder"
                    onChange={(e) => {
                        search(e.target.value);
                    }}
                    placeholder="Find a Machinefile"
                    type="search"
                    value={filter}
                />
            )}
            <FolderRows empty={folder.files.length === 0} files={files} />
        </>
    );
}

function useOpenFolder() {
    const { begin } = usePage();
    const { documents } = useBook();
    const { replace } = useFolder();
    const [busy, reading] = useState(false);
    const [error, report] = useState('');
    async function open(files: File[]) {
        if (files.length === 0) {
            return;
        }
        reading(true);
        report('');
        try {
            replace(await readFolder(files, documents));
        } catch (error_) {
            report(String(error_));
        } finally {
            reading(false);
        }
    }
    return {
        busy,
        error,
        report,
        open: (files: File[]) => {
            begin(async () => {
                await open(files);
            });
        },
    };
}

function AliasButton({ alias, open }: { alias: string; open: () => void }) {
    return (
        <button
            aria-label="Change the local source name"
            className="mf-alias"
            onClick={open}
            type="button"
        >
            @{alias} <I n="chevron-down" />
        </button>
    );
}

function FolderName({ folder }: { folder: Folder }) {
    const { replace } = useFolder();
    const [name, rename] = useState(folder.alias);
    const [editing, edit] = useState(false);
    if (!editing) {
        return (
            <AliasButton
                alias={folder.alias}
                open={() => {
                    rename(folder.alias);
                    edit(true);
                }}
            />
        );
    }
    const valid = validAlias(name);
    return (
        <span className="mf-rename">
            <input
                {...AS_TYPED}
                aria-invalid={!valid}
                aria-label="Local source name"
                autoFocus
                maxLength={63}
                onChange={(e) => {
                    rename(e.target.value);
                }}
                onKeyDown={(e) => {
                    if (e.key === 'Escape') {
                        edit(false);
                    }
                }}
                placeholder="team"
                value={name}
            />
            <Btn
                disabled={!valid}
                onClick={() => {
                    replace({ ...folder, alias: name });
                    edit(false);
                }}
            >
                Use name
            </Btn>
            <Btn
                onClick={() => {
                    edit(false);
                }}
            >
                Cancel
            </Btn>
            <small>
                {valid
                    ? `Resolve @${name}/… in this window. YAML stays unchanged.`
                    : 'Use lowercase letters, digits and dashes. The name spwn is reserved.'}
            </small>
        </span>
    );
}

function FolderTitle({ folder }: { folder: Folder | undefined }) {
    return (
        <div className="mf-name">
            <h2>{folder?.name ?? 'Local folder'}</h2>
            {folder ? (
                <div className="mf-counts">
                    <FolderName folder={folder} key={folder.name} />
                    <span>
                        {countLabel(folder.files.length, 'Machinefile')} ·{' '}
                        {countLabel(folder.plugins.size, 'plugin')}
                        {folder.packs.size > 0 && ` · ${countLabel(folder.packs.size, 'pack')}`}
                    </span>
                </div>
            ) : (
                <p>Read Machinefiles and plugins from a project or a Git checkout.</p>
            )}
        </div>
    );
}

function browse(input: HTMLInputElement | null) {
    if (input) {
        input.webkitdirectory = true;
        input.click();
    }
}

export function FolderShelf() {
    const { folder, replace } = useFolder();
    const input = useRef<HTMLInputElement>(null);
    const { busy, error, report, open } = useOpenFolder();
    return (
        <section aria-label="Local folder" className="mf-folder">
            <div className="mf-heading">
                <span className="mf-folder-mark">
                    <I n="folder" />
                </span>
                <FolderTitle folder={folder} />
                <div className="mf-buttons">
                    <Btn
                        disabled={busy}
                        onClick={() => {
                            browse(input.current);
                        }}
                    >
                        {busy ? 'Reading…' : folder ? 'Choose folder' : 'Open folder'}
                    </Btn>
                    {folder && (
                        <Btn
                            aria-label="Close folder"
                            disabled={busy}
                            i="x"
                            onClick={() => {
                                replace(undefined);
                                report('');
                            }}
                        />
                    )}
                </div>
            </div>
            <input
                {...AS_TYPED}
                aria-label="Choose a local folder"
                hidden
                multiple
                onChange={(e) => {
                    const files = Array.from(e.target.files ?? []);
                    e.target.value = '';
                    open(files);
                }}
                ref={input}
                type="file"
            />
            {error && <p role="alert">{error}</p>}
            {folder && (
                <>
                    <p className="mf-hint">
                        Read-only snapshot. Open a file to edit a copy. Choose the folder again to
                        refresh it.
                    </p>
                    <FolderContents folder={folder} key={folder.name} />
                </>
            )}
        </section>
    );
}
