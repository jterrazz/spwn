import type { ReactElement, ReactNode } from 'react';

import type { Composed, Piece } from '../../../../../application/fleet/composed.ts';
import type { LibraryEntry } from '../../../../../application/fleet/model.ts';
import type { Area, Changing } from './changing.ts';
import { Planned } from './rewriting.tsx';
import { identity } from './title.ts';

// value: what the parts of a composition are drawn from: the file, the Library its pieces are found in, and the change
// value: being made, none for a file that cannot be written.
export type Made = {
    readonly changing: Changing | undefined;
    readonly composed: Composed;
    readonly library: readonly LibraryEntry[];
    readonly open: (file: string) => void;
};

// invariant: what a file at fault leaves out is unknown, and never said to be what a file without it gives.
export const isTorn = ({ faults }: Composed): boolean => faults.length > 0;

export const entryOf = (
    { library }: Pick<Made, 'library'>,
    name: string,
): LibraryEntry | undefined => library.find(({ id }) => id === name);

/** The title of a piece of the Library, or its name when the Library does not hold it. */
export function titleIn(made: Pick<Made, 'library'>, name: string): string {
    const entry = entryOf(made, name);
    return entry === undefined ? name : identity(entry).title;
}

/** A piece by its title, which opens its page when the Library holds it. */
export function Linked({
    made,
    piece,
}: {
    readonly made: Made;
    readonly piece: Piece;
}): ReactElement {
    return entryOf(made, piece.name) === undefined ? (
        <>{piece.title}</>
    ) : (
        <button
            className="lnk"
            onClick={() => {
                made.open(piece.name);
            }}
            title={piece.name}
            type="button"
        >
            {piece.title}
        </button>
    );
}

/** The file a part comes from: this one, or one it builds on, which its name opens. */
export function From({ from, made }: { readonly from: string; readonly made: Made }): ReactElement {
    return from === made.composed.file || from === '' ? (
        <>In this file</>
    ) : (
        <>
            From{' '}
            <Linked made={made} piece={{ name: from, source: '', title: titleIn(made, from) }} />
        </>
    );
}

/** What opens the change of one part, on a file that can be written. */
export function Press({
    area,
    made: { changing },
    name,
    verb,
}: {
    readonly area: Area;
    readonly made: Made;
    readonly name: string;
    readonly verb: string;
}): null | ReactElement {
    return changing === undefined ? null : (
        <button
            aria-expanded={changing.area === area}
            aria-label={name}
            className="btn sm ghost"
            onClick={() => {
                changing.start(area);
            }}
            type="button"
        >
            {verb}
        </button>
    );
}

/** The change of one part, under it, once it was opened. */
export function Panel({
    area,
    children,
    made,
}: {
    readonly area: Area;
    readonly children: ReactNode;
    readonly made: Made;
}): null | ReactElement {
    return made.changing === undefined ? null : (
        <Planned
            area={area}
            changing={made.changing}
            named={(file) => titleIn(made, file)}
            open={made.open}
        >
            {children}
        </Planned>
    );
}
