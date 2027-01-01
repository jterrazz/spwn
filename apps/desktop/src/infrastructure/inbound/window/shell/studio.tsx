import { useRef, useState } from 'react';

import { AS_TYPED } from '../parts/typed.ts';
import { Computer } from '../ui/computer.tsx';
import { usePage } from './context.tsx';
import { Btn, I, route } from './controls.tsx';
import { useDiscarding } from './draft-discarding.ts';
import { useEditor } from './draft-session.ts';
import { sizeLabel } from './selections.ts';
import { sourceOf } from './source.ts';

function NewFile() {
    const { editFile, original } = useEditor();
    return (
        <Btn
            i="file-plus-2"
            onClick={() => {
                editFile('blank', 'untitled', original('blank'));
            }}
        >
            New Machinefile
        </Btn>
    );
}

function useImport() {
    const { importFile } = useEditor();
    const [error, report] = useState('');
    async function read(file?: File) {
        if (!file) {
            return;
        }
        try {
            importFile(file.name, await sourceOf(file));
        } catch (error_) {
            report(String(error_).slice(0, 160));
        }
    }

    return { error, report, read };
}
function StartingPoints() {
    const { begin } = usePage();
    const { open } = useEditor();
    const { read, report, error } = useImport();
    const input = useRef<HTMLInputElement>(null);
    return (
        <>
            {' '}
            <div className="build-actions">
                <button
                    onClick={() => {
                        open(route('library'));
                    }}
                >
                    <I n="shelf" />
                    <b>Browse templates</b>
                    <span>Customize a ready-made setup</span>
                </button>
                <button
                    onClick={() => {
                        open(route('images'));
                    }}
                >
                    <I n="hard-drive" />
                    <b>Start from an OS</b>
                    <span>Choose a base image</span>
                </button>
                <button onClick={() => input.current?.click()}>
                    <I n="file-code" />
                    <b>Import YAML</b>
                    <span>Open a local Machinefile</span>
                </button>
                <input
                    {...AS_TYPED}
                    accept=".yaml,.yml"
                    aria-label="Import Machinefile"
                    hidden
                    onChange={(e) => {
                        report('');
                        const file = e.target.files?.[0];
                        begin(async () => {
                            await read(file);
                        });
                        e.target.value = '';
                    }}
                    ref={input}
                    type="file"
                />
            </div>
            {error && <p role="alert">{error}</p>}
        </>
    );
}
function DraftRow({
    discard,
    isOpen = false,
    name,
    open,
    says,
}: {
    discard: () => void;
    isOpen?: boolean;
    name: string;
    open: () => void;
    says: string;
}) {
    return (
        <div>
            <button aria-label={isOpen ? 'Resume draft' : `Open ${name}`} onClick={open}>
                <I n={isOpen ? 'draft' : 'file-code'} />
                <b>{name}</b>
                <span>{says}</span>
            </button>
            <Btn
                aria-label={isOpen ? 'Delete the draft left open' : `Delete ${name}`}
                onClick={discard}
            >
                Delete
            </Btn>
        </div>
    );
}
function Files() {
    const { open, editFile, saved, resume, draftName } = useEditor();
    const discard = useDiscarding();
    return (
        <div className="build-files">
            {resume && (
                <DraftRow
                    discard={discard.open}
                    isOpen
                    name={draftName || 'Untitled'}
                    open={() => {
                        open(route('compose'));
                    }}
                    says="Left open · Resume draft"
                />
            )}
            {Object.entries(saved).map(([name, file]) => (
                <DraftRow
                    discard={() => {
                        discard.saved(name);
                    }}
                    key={name}
                    name={name}
                    open={() => {
                        editFile(file.origin, name, file.doc, file);
                    }}
                    says={[
                        file.doc.image?.split('/').pop() ?? 'No explicit image',
                        sizeLabel(file.doc),
                    ]
                        .filter(Boolean)
                        .join(' · ')}
                />
            ))}
            {!resume && !Object.keys(saved).length && (
                <div className="build-empty">
                    <div>
                        <I n="draft" />
                        <b>No drafts yet</b>
                        <p>Start with a blank Machinefile or adapt a template.</p>
                        <NewFile />
                    </div>
                    <Computer active host={false} />
                </div>
            )}
        </div>
    );
}
export function DraftShelf() {
    const { saved, resume, unread } = useEditor();
    return (
        <div className="build-shelf">
            <StartingPoints />
            <div className="build-list-head">
                <h2>Drafts</h2>
                {(resume || Object.keys(saved).length > 0) && <NewFile />}
            </div>
            <Files />{' '}
            <p className="build-note">
                Drafts are kept on this Mac, in Spwn alone, until you save them to a folder or
                delete them.
                {unread &&
                    ' Some drafts could not be read. They are left on this Mac, out of this list.'}
            </p>
        </div>
    );
}

export function ImageDraft({ name }: { name: string }) {
    const { editFile, catalogue: ds, original } = useEditor();
    if (!Object.hasOwn(ds.images, name)) {
        return null;
    }
    return (
        <Btn
            i="draft"
            onClick={() => {
                editFile('blank', `${name}-custom`, {
                    ...original('blank'),
                    image: `@spwn/${name}`,
                });
            }}
        >
            Use this image
        </Btn>
    );
}
export function ImageArt({ name, system }: { name: string; system: string }) {
    return (
        <div aria-hidden className="sp-image-art">
            <div className="sp-layers">
                <i />
                <i />
                <i>
                    <I
                        n={
                            name === 'macos-xcode'
                                ? 'code-xml'
                                : system === 'Linux'
                                  ? 'terminal'
                                  : 'app-window'
                        }
                    />
                </i>
            </div>
            <small>{system}</small>
        </div>
    );
}
export function CopyTemplate({ id }: { id: string }) {
    const { editFile, catalogue: ds, original } = useEditor();
    const key = id?.startsWith('@spwn/') ? id.slice(6) : undefined;
    if (key === undefined || key === '' || !Object.hasOwn(ds.machinefiles, key)) {
        return null;
    }
    return (
        <Btn
            i="pencil"
            onClick={() => {
                editFile(key, `${key}-custom`, original(key));
            }}
        >
            Edit a copy
        </Btn>
    );
}
