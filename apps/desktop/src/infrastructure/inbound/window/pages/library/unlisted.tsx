import { Section } from '@spwn/components/graphite';
import type { ReactElement, ReactNode } from 'react';

import type { Fleet, Unlisted as Source } from '../../../../../application/fleet/gateway.ts';
import type { Call } from '../../../../../application/fleet/model.ts';
import type { Read } from '../../../../../application/fleet/read.ts';

type Acting = { readonly act: (call: Call) => void; readonly built: Fleet['built'] };

function Row({ act, built, source }: Acting & { readonly source: Source }): ReactElement {
    const { moved, name } = source;
    const call = { inputs: { name }, name: 'sources.update' };
    return (
        <div className="row two">
            <div className="tx">
                <span className="val">{name}</span>
                <span className="t3">
                    {moved
                        ? 'Its clone has moved since Spwn read it, so its files are not listed.'
                        : 'It could not be read, so its files are not listed.'}
                </span>
            </div>
            {moved && built(call.name, call) ? (
                <button
                    className="btn sm ghost"
                    onClick={() => {
                        act(call);
                    }}
                    type="button"
                >
                    {`Update ${name}…`}
                </button>
            ) : null}
        </div>
    );
}

// invariant: a shared source whose files are missing from the Library is named with why, never left out in silence.
export function Unlisted({
    read,
    ...acting
}: Acting & { readonly read: Read<readonly Source[]> }): ReactNode {
    return read.kind === 'read' && read.value.length > 0 ? (
        <Section title="Shared sources">
            {read.value.map((source) => (
                <Row {...acting} key={source.name} source={source} />
            ))}
        </Section>
    ) : null;
}
