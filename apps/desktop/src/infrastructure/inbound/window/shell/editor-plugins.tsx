import { useState } from 'react';

import { AS_TYPED } from '../parts/typed.ts';
import { Btn, I } from './controls.tsx';
import { useDefinitions } from './draft-window.tsx';
import type { List, Machinefile, PluginUse } from './drafts.ts';
import { explainPlugins } from './requests.ts';
import {
    changeMethod,
    hasOptions,
    methodOf,
    parents,
    pluginName,
    toggleEntry,
    withoutList,
} from './selections.ts';

type Fields = { doc: Machinefile; update: (next: Machinefile) => void };

function Selected({ doc, update, item }: Fields & { item: PluginUse }) {
    const id = pluginName(item);
    const { lookup } = useDefinitions();
    const definition = lookup('plugins', id);
    const via = methodOf(item);
    const options = hasOptions(item);
    const methods = [...new Set([...(via ? [via] : []), ...(definition?.methods ?? [])])];
    return (
        <div className="mf-software-row">
            <span className="mf-label">
                {id.replace(/^@spwn\//u, '')}
                {!definition && <small>Outside the built-in catalogue</small>}
                {options && <small>Edit this selection and its options in YAML.</small>}
            </span>
            {methods.length > 0 && (
                <select
                    aria-label={`Install ${id} with`}
                    disabled={options}
                    onChange={(e) => {
                        update(changeMethod(doc, id, e.target.value));
                    }}
                    value={via}
                >
                    <option value="">Auto</option>
                    {methods.map((method) => (
                        <option key={method} value={method}>
                            {method}
                        </option>
                    ))}
                </select>
            )}
            <Btn
                aria-label={`Remove ${id}`}
                i="x"
                onClick={() => {
                    update(toggleEntry(doc, 'plugins', id));
                }}
                title={`Remove ${id}`}
            />
        </div>
    );
}

function Reasons({ doc }: { doc: Machinefile }) {
    const { lookup } = useDefinitions();
    const { why, cycle, unknown, truncated } = explainPlugins(doc, lookup);
    const indirect = [...why].filter(([, origins]) => origins.some((x) => x !== 'This file'));
    if (!why.size && !unknown.length) {
        return null;
    }
    return (
        <>
            {cycle && <p role="alert">Dependency cycle · {cycle.join(' → ')}</p>}
            {truncated && <p role="alert">This dependency graph is too large to show in full.</p>}
            <details className="mf-reasons">
                <summary>Why these plugins? · {why.size} referenced</summary>
                <p className="mf-hint">
                    Direct requests, packs and their known dependencies. Parent files, platform
                    choices and installed software are outside this view.
                </p>
                {unknown.length > 0 && <p>Unavailable in the catalogue · {unknown.join(', ')}</p>}
                {indirect.length === 0 && (
                    <p>No other requirements found in the available definitions.</p>
                )}
                {indirect.map(([id, origins]) => (
                    <div className="mf-edge" key={id}>
                        <b>{id}</b>
                        <span>Requested by {origins.join(', ')}</span>
                    </div>
                ))}
            </details>
        </>
    );
}

function Selector({ doc, update, k }: Fields & { k: List }) {
    const [search, find] = useState('');
    const { available } = useDefinitions();
    const match = available(k).filter(
        ({ id, value }) =>
            value.internal !== true &&
            `${id} ${value.summary ?? ''}`.toLowerCase().includes(search.toLowerCase()),
    );
    return (
        <>
            <input
                {...AS_TYPED}
                aria-label="Search catalog"
                autoFocus
                onChange={(e) => {
                    find(e.target.value);
                }}
                placeholder={`Search ${k}`}
                value={search}
            />
            <div className="st-catalog">
                {match.map(({ id, value }) => (
                    <Btn
                        i={doc[k]?.some((x) => pluginName(x) === id) === true ? 'check' : 'plus'}
                        key={id}
                        onClick={() => {
                            update(toggleEntry(doc, k, id));
                        }}
                    >
                        <b>{id.replace(/^@spwn\//u, '')}</b> {value.summary}
                    </Btn>
                ))}
                {!match.length && <p>No matches in the available definitions.</p>}
            </div>
        </>
    );
}

function Inheritance({ doc, update, k }: Fields & { k: List }) {
    if (!parents(doc).length) {
        return null;
    }
    if (!doc[k]) {
        return (
            <p className="mf-hint">Inherited if set. Adding {k} here replaces the parent list.</p>
        );
    }
    return (
        <p className="mf-hint">
            This list replaces the parent list.{' '}
            {doc[k].length === 0 && (
                <button
                    onClick={() => {
                        update(withoutList(doc, k));
                    }}
                    type="button"
                >
                    Use inherited {k}
                </button>
            )}
        </p>
    );
}

function Packs({ doc, update }: Fields) {
    const { lookup } = useDefinitions();
    return (
        <div className="st-tags">
            {doc.packs?.map((id) => (
                <Btn
                    key={id}
                    onClick={() => {
                        update(toggleEntry(doc, 'packs', id));
                    }}
                    title={`Remove ${id}`}
                >
                    {id.replace(/^@spwn\//u, '')} {lookup('packs', id)?.plugins?.length} <I n="x" />
                </Btn>
            ))}
        </div>
    );
}

export function Software({ doc, update }: Fields) {
    const [adding, choose] = useState<List>();
    return (
        <div className="st-card mf-software">
            {(['packs', 'plugins'] as const).map((k) => (
                <div key={k}>
                    <div className="st-row">
                        <h3 className="st-grow">
                            <I n={k === 'packs' ? 'layers' : 'package'} />
                            {k === 'packs' ? 'Packs' : 'Plugins'}
                        </h3>
                        <Btn
                            i={adding === k ? 'x' : 'plus'}
                            onClick={() => {
                                choose(adding === k ? undefined : k);
                            }}
                        >
                            {adding === k ? 'Close' : `Add ${k.slice(0, -1)}`}
                        </Btn>
                    </div>
                    {k === 'packs' ? (
                        <Packs doc={doc} update={update} />
                    ) : (
                        doc.plugins?.map((item) => (
                            <Selected
                                doc={doc}
                                item={item}
                                key={pluginName(item)}
                                update={update}
                            />
                        ))
                    )}
                    <Inheritance doc={doc} k={k} update={update} />
                    {adding === k && <Selector doc={doc} k={k} update={update} />}
                </div>
            ))}
            <Reasons doc={doc} />
        </div>
    );
}
