import { Button, Section } from '@spwn/components/graphite';
import { useId, useMemo, useState } from 'react';
import type { ReactElement } from 'react';

import type { Composed, Composing } from '../../../../../application/fleet/composed.ts';
import { shortOf } from '../../../../../application/fleet/folders.ts';
import { Icon } from '../../parts/icons.tsx';
import { usePage, useRead } from '../../shell/context.tsx';

// value: the text of a file, read only once somebody opens it.
function Text({
    composing,
    file,
}: {
    readonly composing: Composing;
    readonly file: string;
}): ReactElement {
    const read = useRead(useMemo(() => composing.text(file), [composing, file]));
    if (read.kind === 'read') {
        return (
            <pre aria-label="The text of the file" className="code" tabIndex={0}>
                {read.value.text}
            </pre>
        );
    }
    return <p className="none">{read.kind === 'waiting' ? 'Reading the file…' : read.said}</p>;
}

// value: where a file is, whether it is the person's to write, and what else it sets that this page does not draw.
function Place({
    composed: { others, path, writable },
}: {
    readonly composed: Composed;
}): ReactElement {
    const keys = [...new Set(others.map(({ key }) => key))];
    return (
        <>
            {writable ? null : (
                <p className="none">It is not in a folder of yours, so it is read only here.</p>
            )}
            {path === undefined ? null : (
                <p className="none folder-path" title={path}>
                    {shortOf(path, [])}
                </p>
            )}
            {keys.length === 0 ? null : (
                <p className="none">
                    It also sets{' '}
                    {keys.map((key, at) => (
                        <span key={key}>
                            {at === 0 ? '' : ', '}
                            <code>{key}</code>
                        </span>
                    ))}
                    .
                </p>
            )}
        </>
    );
}

/** The file itself: where it is, what opens it in the editor, and its text, one press away and read only. */
export function File({
    composed,
    composing,
}: {
    readonly composed: Composed;
    readonly composing: Composing;
}): ReactElement {
    const { begin, shell } = usePage();
    const [isOpen, setOpen] = useState(false);
    const [refused, setRefused] = useState('');
    const id = useId();
    const { file, writable } = composed;
    const { editFile } = shell ?? {};
    return (
        <Section
            action={
                writable && editFile !== undefined ? (
                    <Button
                        press={() => {
                            begin(async () => {
                                const opened = await editFile(file);
                                setRefused(opened.state === 'refused' ? opened.why : '');
                            });
                        }}
                        small
                        weight="quiet"
                    >
                        Open in your editor
                    </Button>
                ) : undefined
            }
            title="The file"
        >
            {refused === '' ? null : (
                <p className="none" role="alert">
                    {refused}
                </p>
            )}
            <Place composed={composed} />
            <button
                aria-controls={id}
                aria-expanded={isOpen}
                className="later fold"
                onClick={() => {
                    setOpen(!isOpen);
                }}
                type="button"
            >
                <Icon name={isOpen ? 'down' : 'chev'} />
                <span>{isOpen ? 'Hide the text' : 'Show the text'}</span>
            </button>
            <div id={id}>{isOpen ? <Text composing={composing} file={file} /> : null}</div>
        </Section>
    );
}
