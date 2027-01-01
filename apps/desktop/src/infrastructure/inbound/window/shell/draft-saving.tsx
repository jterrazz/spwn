import { useId, useLayoutEffect, useRef } from 'react';

import { shortOf, titleOf } from '../../../../application/fleet/folders.ts';
import type { Folder } from '../../../../application/fleet/gateway.ts';
import { writableIn } from '../../../../application/fleet/making.ts';
import type { Previewed } from '../../../../application/fleet/making.ts';
import { AS_TYPED } from '../parts/typed.ts';
import { usePage } from './context.tsx';
import { Btn, useValue } from './controls.tsx';
import { useSaving } from './saving.ts';
import type { Place, Step } from './saving.ts';

const OWN: Place = { name: 'yours', own: true };

function Text({ at, lines }: { at?: number | undefined; lines: readonly string[] }) {
    return (
        <ol aria-label="Text of the file" className="st-text">
            {[...lines.entries()].map(([before, line]) => (
                <li aria-current={before + 1 === at ? true : undefined} key={before}>
                    <code>{line}</code>
                </li>
            ))}
        </ol>
    );
}

function Foretold({
    answer: { lines, missing, path, says },
    folders,
}: {
    answer: Extract<Previewed, { kind: 'foretold' }>;
    folders: readonly Folder[];
}) {
    return (
        <>
            <p className="st-where">
                New file <b>{shortOf(path, folders)}</b>
            </p>
            {missing.length > 0 && (
                <div className="st-missing" role="note">
                    <p>
                        {`Not found: ${missing.join(', ')}. You can save this file, but no machine can be made from it until ${missing.length === 1 ? 'this is' : 'these are'} found.`}
                    </p>
                </div>
            )}
            <Text lines={lines} />
            <h3>What it gives</h3>
            <dl className="st-says">
                {says.map(({ said, title }) => (
                    <div key={title}>
                        <dt>{title}</dt>
                        <dd>{said}</dd>
                    </div>
                ))}
            </dl>
        </>
    );
}

type Blame = { at?: number | undefined; beside: string; said: string };

// value: what a refusal says and the part of the question it stands beside.
function blameOf(step: Step): Blame | undefined {
    if (step.kind === 'unnamed') {
        return { beside: 'name', said: step.said };
    }
    if (step.kind !== 'shown' || step.answer.kind === 'foretold') {
        return undefined;
    }
    return step.answer.kind === 'refused'
        ? { at: step.answer.line, beside: step.answer.beside ?? 'all', said: step.answer.said }
        : { beside: 'all', said: 'This keeps changing. Nothing was written. Try again.' };
}

type Saving = ReturnType<typeof useSaving>;

// invariant: a folder is asked for only when there is more than one, and the one chosen stays drawn once it is gone.
function Into({
    blame,
    saving: { name, place, rename, to },
    writable,
}: {
    blame: Blame | undefined;
    saving: Saving;
    writable: readonly Folder[];
}) {
    const id = useId();
    const places: readonly Place[] = writable.some((one) => one.name === place.name)
        ? writable
        : [...writable, place];
    const isNamed = blame?.beside !== 'name';
    return (
        <div className="st-into">
            {places.length > 1 && (
                <label>
                    Folder
                    <select
                        aria-describedby={id}
                        onChange={(event) => {
                            const next = places.find((one) => one.name === event.target.value);
                            to(next ?? place);
                        }}
                        value={place.name}
                    >
                        {places.map((one) => (
                            <option key={one.name} value={one.name}>
                                {titleOf({ faults: [], files: [], ...one })}
                            </option>
                        ))}
                    </select>
                </label>
            )}
            <label>
                Name
                <input
                    {...AS_TYPED}
                    aria-describedby={id}
                    aria-invalid={!isNamed}
                    maxLength={63}
                    onChange={(event) => {
                        rename(event.target.value);
                    }}
                    value={name}
                />
            </label>
            {(blame?.beside === 'folder' || !isNamed) && (
                <p className="st-warn" id={id} role="alert">
                    {blame?.said}
                </p>
            )}
        </div>
    );
}

function Preview({
    blame,
    folders,
    step,
    text,
}: {
    blame: Blame | undefined;
    folders: readonly Folder[];
    step: Step;
    text: string;
}) {
    return (
        <section aria-label="What will be written" className="st-preview" tabIndex={0}>
            {step.kind !== 'unnamed' && step.moved && (
                <p className="st-missing" role="status">
                    Something changed since you read this. This is what will be written now. To
                    write it, press Save again.
                </p>
            )}
            {step.kind === 'reading' && <p role="status">Checking this file…</p>}
            {(blame?.beside === 'all' || blame?.beside === 'text') && (
                <p className="st-warn" role="alert">
                    {blame.said}
                </p>
            )}
            {blame?.beside === 'text' && (
                <Text at={blame.at} lines={text.replace(/\n$/u, '').split('\n')} />
            )}
            {'answer' in step && step.answer.kind === 'foretold' && (
                <Foretold answer={step.answer} folders={folders} />
            )}
        </section>
    );
}

/** The question before a draft is saved: its folder, its name, and exactly what will be written there. */
export function DraftSaving({
    dismiss,
    made,
    name,
    text,
}: {
    dismiss: () => void;
    made: () => void;
    name: string;
    text: string;
}) {
    const id = useId();
    const dialog = useRef<HTMLDialogElement>(null);
    // invariant: the dialog closes while it is still in the page, which gives the focus back to its button.
    useLayoutEffect(() => {
        const element = dialog.current;
        element?.showModal();
        return () => {
            element?.close();
        };
    }, []);
    const { fleet } = usePage();
    const folders = useValue(fleet.folders) ?? [];
    const writable = writableIn(folders);
    const saving = useSaving({ made, name, own: writable.find((one) => one.own) ?? OWN, text });
    const { step } = saving;
    const blame = blameOf(step);
    return (
        <dialog
            aria-labelledby={id}
            className="st-review st-saving"
            onCancel={dismiss}
            ref={dialog}
        >
            <h2 id={id}>Save to a folder</h2>
            <p>Spwn writes this one file. No machine changes.</p>
            <Into blame={blame} saving={saving} writable={writable} />
            <Preview blame={blame} folders={folders} step={step} text={text} />
            <div className="st-row st-acts">
                <Btn onClick={dismiss}>Cancel</Btn>
                <Btn
                    cls="st-dark"
                    disabled={step.kind !== 'shown' || step.answer.kind !== 'foretold'}
                    onClick={saving.write}
                >
                    {step.kind === 'writing' ? 'Saving…' : 'Save'}
                </Btn>
            </div>
        </dialog>
    );
}
