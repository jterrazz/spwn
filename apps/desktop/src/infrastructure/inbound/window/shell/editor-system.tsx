import { useId, useState } from 'react';

import { AS_TYPED } from '../parts/typed.ts';
import { Btn, I } from './controls.tsx';
import { useBook } from './draft-window.tsx';
import type { Machinefile } from './drafts.ts';
import { useFolder } from './folder-context.tsx';
import { parents } from './selections.ts';

type Fields = { doc: Machinefile; update: (next: Machinefile) => void };

function ParentPicker({ ids, change }: { ids: string[]; change: (names: string[]) => void }) {
    const { catalogue } = useBook();
    const { folder } = useFolder();
    const [value, setValue] = useState('');
    const list = useId();

    const next = value.trim();
    return (
        <div className="st-row">
            <input
                {...AS_TYPED}
                aria-label="Parent Machinefile"
                list={list}
                onChange={(event) => {
                    setValue(event.target.value);
                }}
                placeholder="@source/base"
                value={value}
            />
            <datalist id={list}>
                {folder?.files.map((file) => (
                    <option key={file.name} value={`@${folder.alias}/${file.name}`} />
                ))}
                {Object.keys(catalogue.machinefiles).map((name) => (
                    <option key={name} value={`@spwn/${name}`} />
                ))}
            </datalist>
            <Btn
                disabled={!next || ids.includes(next)}
                i="plus"
                onClick={() => {
                    change([...ids, next]);
                    setValue('');
                }}
            >
                Add parent
            </Btn>
        </div>
    );
}

function Bases({ doc, update }: Fields) {
    const ids = parents(doc);
    function change(names: string[]) {
        const updated = { ...doc };
        if (names.length) {
            updated.extends = names;
        } else {
            delete updated.extends;
        }
        update(updated);
    }
    return (
        <details className="mf-bases" open={ids.length > 0}>
            <summary>
                <I n="git-branch" />{' '}
                {ids.length ? `Extends · ${ids.length}` : 'Extend a Machinefile'}
            </summary>
            <div className="st-tags">
                {ids.map((id) => (
                    <Btn
                        key={id}
                        onClick={() => {
                            change(ids.filter((x) => x !== id));
                        }}
                        title={`Remove parent ${id}`}
                    >
                        {id}
                        <I n="x" />
                    </Btn>
                ))}
            </div>
            <ParentPicker change={change} ids={ids} />
            <p className="mf-hint">
                Only fields in this file are shown. Spwn resolves parent values and conflicts when
                it reads the file.
            </p>
        </details>
    );
}

function ImagePicker({ doc, update }: Fields) {
    const { catalogue } = useBook();
    return (
        <label>
            Image
            <select
                aria-label="Image"
                onChange={(e) => {
                    const next = { ...doc };
                    if (e.target.value) {
                        next.image = e.target.value;
                    } else {
                        delete next.image;
                    }
                    update(next);
                }}
                value={doc.image ?? ''}
            >
                <option value="">Not set here</option>
                {[
                    ...new Set([
                        ...(doc.image === undefined ? [] : [doc.image]),
                        ...Object.keys(catalogue.images).map((t) => `@spwn/${t}`),
                    ]),
                ].map((t) => (
                    <option key={t} value={t}>
                        {t}
                    </option>
                ))}
            </select>
        </label>
    );
}

function Resources({ doc, update }: Fields) {
    const { size } = doc;
    return (
        <div className="mf-sizing">
            <ImagePicker doc={doc} update={update} />
            {size ? (
                (['cpus', 'memory', 'disk'] as const).map((field, index) => (
                    <label key={field}>
                        {['Cores', 'RAM · GiB', 'Disk · GB'][index]}
                        <input
                            {...AS_TYPED}
                            min="1"
                            onChange={(e) => {
                                update({
                                    ...doc,
                                    size: {
                                        ...size,
                                        [field]: index
                                            ? `${e.target.value}G`
                                            : Number(e.target.value),
                                    },
                                });
                            }}
                            type="number"
                            value={String(size[field]).replace(/G$/u, '')}
                        />
                    </label>
                ))
            ) : (
                <Btn
                    i="plus"
                    onClick={() => {
                        update({ ...doc, size: { cpus: 2, memory: '4G', disk: '32G' } });
                    }}
                >
                    Set size
                </Btn>
            )}
            {size && (
                <Btn
                    aria-label="Remove explicit size"
                    i="x"
                    onClick={() => {
                        const next = { ...doc };
                        delete next.size;
                        update(next);
                    }}
                    title="Remove explicit size"
                />
            )}
        </div>
    );
}

export function SystemFields({ doc, update }: Fields) {
    return (
        <div className="st-card">
            <h3>
                <I n="monitor" />
                System
            </h3>
            <Resources doc={doc} update={update} />
            <input
                {...AS_TYPED}
                aria-label="Summary"
                className="st-summary"
                onChange={(e) => {
                    update({ ...doc, summary: e.target.value });
                }}
                placeholder="Short description"
                value={doc.summary ?? ''}
            />
            <Bases doc={doc} update={update} />
        </div>
    );
}
