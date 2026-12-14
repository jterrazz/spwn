import { useState } from 'react';
import type { ReactElement, ReactNode } from 'react';

import { useOverlays } from '../../overlays/overlaid.tsx';
import { useEditing } from '../extensions/edit.tsx';
import { whyOf } from '../extensions/extension.tsx';
import { resolvedAt, spotOf } from '../extensions/levels.ts';
import { useHeld, useSheet } from '../extensions/source.tsx';
import type { Held } from '../extensions/source.tsx';
import { placedUnder, WhyPopover } from '../extensions/why.tsx';
import type { Why as Said } from '../extensions/why.tsx';

// value: what a setting's origin glyph asks the Why popover to say: the machine, the setting, the extension that sets
// value: it when one does, else the Machinefile that declares it, the value it expects and the file and line.
export type Why = {
    readonly declared: string;
    readonly expected: string;
    readonly extension?: string;
    readonly machine: string;
    readonly machinefile: string;
    readonly setting: string;
};

// value: what the sheet that edits an extension's value is opened on: the extension and the level it writes.
export type Edit = { readonly extension: string; readonly level: string };

// value: the overlays this tab opens: the Machinefile change sheet of the window's overlays, and the sheet that edits
// value: an extension's value and the Why popover of the extensions' tabs; each is handed the element that opened it,
// value: to return the focus there.
export type Openers = {
    readonly change: (machine: string, opener: HTMLElement) => void;
    readonly edit: (edit: Edit, opener: HTMLElement) => void;
    readonly why: (why: Why, opener: HTMLElement) => void;
};

type Popped = { readonly at: { readonly x: number; readonly y: number }; readonly why: Said };

function saidOf(why: Why, held: Held): Said {
    const extension = held.extensions?.find((one) => one.id === why.extension);
    const spot = held.devices === undefined ? undefined : spotOf(held.devices, why.machine);
    const resolved =
        extension === undefined || spot === undefined ? undefined : resolvedAt(extension, spot);
    if (resolved !== undefined && spot !== undefined) {
        return whyOf(resolved, held, spot);
    }
    return {
        declared: why.declared,
        kind: 'machinefile',
        machinefile: why.machinefile,
        value: why.expected,
    };
}

function Styled({ children }: { readonly children: ReactNode }): ReactElement {
    useSheet();
    return <>{children}</>;
}

// invariant: the extensions' sheet is put in the document's head only once one of their overlays is drawn, so that
// invariant: the tab alone draws with its own.
export function useOpeners(): { readonly drawn: ReactNode; readonly openers: Openers } {
    const overlays = useOverlays();
    const held = useHeld();
    const editing = useEditing(held);
    const [popped, setPopped] = useState<null | (Popped & { readonly opener: HTMLElement })>(null);
    const openers: Openers = {
        change: (machine, opener) => {
            overlays.machinefile(machine, opener);
        },
        edit: (edit, opener) => {
            const extension = held.extensions?.find((one) => one.id === edit.extension);
            if (extension !== undefined) {
                editing.open({ extension, level: edit.level }, opener);
            }
        },
        why: (why, opener) => {
            setPopped({ at: placedUnder(opener), opener, why: saidOf(why, held) });
        },
    };
    const drawn =
        editing.sheet === null && popped === null ? null : (
            <Styled>
                {editing.sheet}
                {popped === null ? null : (
                    <WhyPopover
                        at={popped.at}
                        close={() => {
                            setPopped(null);
                            popped.opener.focus();
                        }}
                        why={popped.why}
                    />
                )}
            </Styled>
        );
    return { drawn, openers };
}
