import { Section } from '@spwn/components/graphite';
import { useState } from 'react';
import type { ReactElement } from 'react';

import { servedOf } from '../../../../../application/fleet/read.ts';
import { plural } from '../../../../../application/fleet/said.ts';
import { Unsaid } from './about.tsx';
import type { Kind } from './declared.ts';
import type { Opened } from './opened.ts';
import { followersOf } from './placed.ts';
import { fileName, yamlOf } from './planned.ts';

type Editing = {
    readonly apply: () => void;
    readonly edit: (edited: boolean) => void;
    readonly editing: boolean;
    readonly followers: number;
};

function Edits({ apply, edit, editing, followers }: Editing): ReactElement {
    if (!editing) {
        return (
            <button
                className="btn sm"
                onClick={() => {
                    edit(true);
                }}
                type="button"
            >
                Edit
            </button>
        );
    }
    return (
        <>
            <button
                className="btn sm ghost"
                onClick={() => {
                    edit(false);
                }}
                type="button"
            >
                Discard
            </button>
            <button className="btn sm pri" disabled={followers === 0} onClick={apply} type="button">
                {`Apply to ${plural(followers, 'machine')}…`}
            </button>
        </>
    );
}

function Code({
    editing,
    yaml,
}: {
    readonly editing: boolean;
    readonly yaml: string;
}): ReactElement {
    return (
        <pre className="code">
            {yaml}
            {editing ? (
                <>
                    {'\n'}
                    <ins>+ bun: 1.3</ins>
                </>
            ) : null}
        </pre>
    );
}

// invariant: the YAML is shown on demand; its Edit adds one line, Bun at 1.3 (demo v9), and Apply asks the apply of its
// file to the machines that follow it, through the Ask port; with no YAML served there is nothing to edit.
export function Detail({
    every,
    kind,
}: {
    readonly every: Opened;
    readonly kind: Kind;
}): ReactElement {
    const [shown, show] = useState(false);
    const [edited, edit] = useState(false);
    const file = servedOf(every.entry.file);
    const yaml = yamlOf(every.entry, kind, every.source);
    const followers = followersOf(every.entry.id, every.devices).length;
    const editing = edited && yaml !== undefined && file !== undefined;
    const apply = (): void => {
        if (file !== undefined) {
            every.apply(fileName(file));
        }
    };
    return (
        <>
            <button
                aria-expanded={shown}
                className="disc"
                onClick={() => {
                    show(!shown);
                }}
                type="button"
            >
                {shown ? 'Hide' : 'Show'} the technical detail
            </button>
            {shown ? (
                <Section
                    action={
                        yaml === undefined || file === undefined ? undefined : (
                            <Edits
                                apply={apply}
                                edit={edit}
                                editing={editing}
                                followers={followers}
                            />
                        )
                    }
                    description={
                        editing
                            ? `One line added: it would install Bun on ${plural(followers, 'machine')}.`
                            : undefined
                    }
                    title={file === undefined ? every.entry.id : fileName(file)}
                >
                    {yaml === undefined ? (
                        <Unsaid said="Spwn does not read this file's text yet." />
                    ) : (
                        <Code editing={editing} yaml={yaml} />
                    )}
                </Section>
            ) : null}
        </>
    );
}
