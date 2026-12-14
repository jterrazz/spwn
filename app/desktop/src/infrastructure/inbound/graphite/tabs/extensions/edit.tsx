import { useEffect, useRef, useState } from 'react';
import type { KeyboardEvent, ReactElement, ReactNode } from 'react';

import { commandOf } from '../../../../../application/fleet/commands.ts';
import type { Command } from '../../../../../application/fleet/commands.ts';
import type { Device, Extension } from '../../../../../application/fleet/model.ts';
import { servedOf } from '../../../../../application/fleet/read.ts';
import { plural } from '../../../../../application/fleet/said.ts';
import { Icon } from '../../parts/icons.tsx';
import { aboveOf, levelName, reachOf, setCall, targetOf, unsetCall, valueAt } from './levels.ts';
import type { Held } from './source.tsx';

// value: what the edit sheet is opened on: one extension at one level.
export type Editing = { readonly extension: Extension; readonly level: string };

function reachSaid(extension: Extension, level: string, devices: readonly Device[]): string {
    const reach = reachOf(extension, level, devices);
    const keep =
        reach.keep.length === 0
            ? ''
            : `; ${reach.keep.join(', ')} keep${reach.keep.length > 1 ? ' their' : 's its'} own`;
    return `Applies to: ${plural(reach.get.length, 'machine')}${keep}`;
}

// invariant: Tab and Shift+Tab stay inside the sheet.
function trapped(event: KeyboardEvent<HTMLDivElement>): void {
    if (event.key !== 'Tab') {
        return;
    }
    const inside = [
        ...event.currentTarget.querySelectorAll<HTMLElement>('button:not(:disabled), input'),
    ];
    const [first, last] = [inside[0], inside.at(-1)];
    if (event.shiftKey && document.activeElement === first) {
        event.preventDefault();
        last?.focus();
    } else if (!event.shiftKey && document.activeElement === last) {
        event.preventDefault();
        first?.focus();
    }
}

function CommandLine({
    begin,
    command,
}: {
    readonly begin: Held['begin'];
    readonly command: Command;
}): ReactElement {
    return (
        <div className="cmdline" style={{ marginTop: 'var(--sp1)' }}>
            <code>{'line' in command ? command.line : command.waits}</code>
            <button
                aria-label="Copy the command"
                className="btn sm ghost"
                disabled={!('line' in command)}
                onClick={() => {
                    if ('line' in command) {
                        begin(async () => {
                            await globalThis.navigator.clipboard?.writeText(command.line);
                        });
                    }
                }}
                type="button"
            >
                <Icon name="copy" /> Copy
            </button>
        </div>
    );
}

function Raised({
    children,
    close,
    title,
}: {
    readonly children: ReactNode;
    readonly close: () => void;
    readonly title: string;
}): ReactElement {
    return (
        <div
            className="over"
            onClick={(event) => {
                if (event.target === event.currentTarget) {
                    close();
                }
            }}
            onKeyDown={(event) => {
                if (event.key === 'Escape') {
                    event.preventDefault();
                    close();
                }
            }}
        >
            <div
                aria-label={title}
                aria-modal="true"
                className="sheet wide enter"
                onKeyDown={trapped}
                role="dialog"
            >
                {children}
            </div>
        </div>
    );
}

type Drafted = {
    readonly above: string | undefined;
    readonly command: Command;
    readonly own: string | undefined;
    readonly ready: boolean;
    readonly setValue: (value: string) => void;
    readonly value: string;
};

function useDraft(editing: Editing, held: Held): Drafted {
    const { extension, level } = editing;
    const levels = servedOf(extension.levels);
    const own = levels === undefined ? undefined : valueAt(levels, level);
    const [value, setValue] = useState(own ?? '');
    const call = setCall(extension.id, level, value === '' ? '…' : value);
    const command = commandOf(call, held.fleet?.built ?? (() => false));
    return {
        above: aboveOf(extension, level, held.devices ?? []),
        command,
        own,
        ready: value !== '' && value !== own && 'line' in command,
        setValue,
        value,
    };
}

function Field({
    apply,
    draft,
    name,
}: {
    readonly apply: () => void;
    readonly draft: Drafted;
    readonly name: string;
}): ReactElement {
    const field = useRef<HTMLInputElement>(null);
    useEffect(() => {
        field.current?.focus();
    }, []);
    return (
        <label className="fld">
            <span>{name}</span>
            <input
                autoComplete="off"
                onChange={(event) => {
                    draft.setValue(event.target.value);
                }}
                onKeyDown={(event) => {
                    if (event.key === 'Enter') {
                        event.preventDefault();
                        apply();
                    }
                }}
                placeholder={
                    draft.above === undefined ? 'Not set' : `${draft.above} (from the level above)`
                }
                ref={field}
                value={draft.value}
            />
        </label>
    );
}

// invariant: the sheet sets one value at one level, said with the value above as its placeholder, who it reaches and
// its command; its verb hands the act to Ask, and Escape or Cancel closes it untouched.
export function EditSheet({
    close,
    editing,
    held,
}: {
    readonly close: () => void;
    readonly editing: Editing;
    readonly held: Held;
}): ReactElement {
    const { extension, level } = editing;
    const devices = held.devices ?? [];
    const draft = useDraft(editing, held);
    const remove = (): void => {
        close();
        held.run(unsetCall(extension.id, level));
    };
    const apply = (): void => {
        if (draft.ready) {
            close();
            held.run(setCall(extension.id, level, draft.value));
        }
    };
    const title = `${extension.name} for ${levelName(level, devices, servedOf(extension.deviceOnly) ?? false)}`;
    return (
        <Raised close={close} title={title}>
            <div className="sbody">
                <h2>{title}</h2>
                <Field apply={apply} draft={draft} name={extension.name} />
                <p className="t2 small">{reachSaid(extension, level, devices)}</p>
                {draft.own === undefined ? null : (
                    <div>
                        <button className="btn sm dng" onClick={remove} type="button">
                            Remove this value…
                        </button>
                    </div>
                )}
                <CommandLine begin={held.begin} command={draft.command} />
            </div>
            <div className="ft">
                <button className="btn" onClick={close} type="button">
                    Cancel
                </button>
                <button className="btn pri" disabled={!draft.ready} onClick={apply} type="button">
                    {`Set on ${targetOf(extension, level, devices)}`}
                </button>
            </div>
        </Raised>
    );
}

// value: the edit sheet and how it is opened: from a button, which gets the focus back when the sheet closes.
export function useEditing(held: Held): {
    readonly open: (editing: Editing, opener: HTMLElement) => void;
    readonly sheet: null | ReactElement;
} {
    const [editing, setEditing] = useState<Editing | null>(null);
    const opener = useRef<HTMLElement | null>(null);
    const close = (): void => {
        setEditing(null);
        globalThis.setTimeout(() => {
            opener.current?.focus();
        }, 0);
    };
    return {
        open: (next, from) => {
            opener.current = from;
            setEditing(next);
        },
        sheet: editing === null ? null : <EditSheet close={close} editing={editing} held={held} />,
    };
}
