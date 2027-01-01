import { Button, RowText } from '@spwn/components/graphite';
import { useState } from 'react';
import type { ReactElement } from 'react';

import type { Composed, Edit, Sizes } from '../../../../../application/fleet/composed.ts';
import type { LibraryEntry } from '../../../../../application/fleet/model.ts';
import { Icon } from '../../parts/icons.tsx';
import { AS_TYPED } from '../../parts/typed.ts';
import type { Area, Change, Changing } from './changing.ts';
import { identity } from './title.ts';

const PIECES = { packs: 'pack', plugins: 'plugin' } as const;
const WORDS = {
    base: 'Search Machinefiles and images',
    packs: 'Search packs',
    plugins: 'Search plugins',
} as const;

const heldIn = ({ file, image, packs, parents, plugins }: Composed): ReadonlySet<string> =>
    new Set([
        file,
        ...(image === undefined ? [] : [image.name]),
        ...parents,
        ...packs.flatMap((pack) => [pack.name, ...pack.plugins.map(({ name }) => name)]),
        ...plugins.map(({ name }) => name),
    ]);

type Choosing = Exclude<Area, 'size'>;

// value: what a part of a file can take from the Library: what it does not hold already, those of the words searched.
function takenFrom(
    area: Choosing,
    composed: Composed,
    library: readonly LibraryEntry[],
): readonly LibraryEntry[] {
    const held = heldIn(composed);
    return library.filter(
        ({ id, kind }) =>
            !held.has(id) &&
            (area === 'base' ? kind === 'machinefile' || kind === 'image' : kind === PIECES[area]),
    );
}

const wordsOf = (entry: LibraryEntry): string =>
    `${entry.id}\n${identity(entry).title}\n${entry.sentence}`.toLowerCase();

function changeTo(area: Choosing, entry: LibraryEntry): Change {
    const { title } = identity(entry);
    if (area !== 'base') {
        return { edit: { add: [entry.id] }, title: `Add ${title}` };
    }
    return entry.kind === 'image'
        ? { edit: { image: entry.id }, title: `Use the image ${title}` }
        : { edit: { extends: entry.id }, title: `Start from ${title}` };
}

function Pick({
    area,
    changing,
    entry,
}: {
    readonly area: Choosing;
    readonly changing: Changing;
    readonly entry: LibraryEntry;
}): ReactElement {
    const { icon, source, title } = identity(entry);
    const kind = entry.kind === 'image' ? 'Image' : 'Machinefile';
    return (
        <li>
            <button
                className="row two go"
                onClick={() => {
                    changing.ask(area, changeTo(area, entry));
                }}
                type="button"
            >
                <Icon name={icon} />
                <RowText detail={entry.sentence} title={title} />
                <span className="t3 small">{area === 'base' ? `${kind} · ${source}` : source}</span>
            </button>
        </li>
    );
}

/** What a part of a file is chosen from: the Library, searched, one press for one piece, whose plan then takes its place. */
export function Picking({
    area,
    changing,
    composed,
    library,
}: {
    readonly area: Choosing;
    readonly changing: Changing;
    readonly composed: Composed;
    readonly library: readonly LibraryEntry[];
}): ReactElement {
    const [words, setWords] = useState('');
    const all = takenFrom(area, composed, library);
    const found = all.filter((entry) => wordsOf(entry).includes(words.trim().toLowerCase()));
    return (
        <>
            <div className="picked">
                <label className="fsearch">
                    <Icon name="search" />
                    <input
                        {...AS_TYPED}
                        aria-label={WORDS[area]}
                        autoFocus
                        onChange={(event) => {
                            setWords(event.target.value);
                        }}
                        placeholder={WORDS[area]}
                        type="search"
                        value={words}
                    />
                </label>
                <Button press={changing.close} weight="quiet">
                    Cancel
                </Button>
            </div>
            <ul aria-label="From the Library" className="picks">
                {found.map((entry) => (
                    <Pick area={area} changing={changing} entry={entry} key={entry.id} />
                ))}
            </ul>
            {found.length === 0 ? (
                <p role="status">
                    {all.length === 0
                        ? 'The Library has nothing else to add here.'
                        : 'Nothing in the Library has these words.'}
                </p>
            ) : null}
        </>
    );
}

const GB = /^(?<count>\d+)G$/u;
const gbOf = (size: string | undefined): string => GB.exec(size ?? '')?.groups?.count ?? '';

const FIELDS = [
    ['cpus', 'CPUs', /^[1-9]\d{0,3}$/u],
    ['memory', 'Memory, GB', /^[1-9]\d{0,5}$/u],
    ['disk', 'Disk, GB', /^[1-9]\d{0,5}$/u],
] as const;

type Typed = Readonly<Record<'cpus' | 'disk' | 'memory', string>>;

const typedOf = ({ cpus, disk, memory }: Sizes): Typed => ({
    cpus: cpus === undefined ? '' : String(cpus),
    disk: gbOf(disk),
    memory: gbOf(memory),
});

/** The size of the machines of a file, each part a number: only what differs from the file is asked. */
export function Sizing({
    changing,
    size = {},
}: {
    readonly changing: Changing;
    readonly size?: Sizes | undefined;
}): ReactElement {
    const was = typedOf(size);
    const [typed, setTyped] = useState(was);
    const moved = FIELDS.filter(([key]) => typed[key] !== was[key] && typed[key] !== '');
    const isRight = moved.length > 0 && moved.every(([key, , shape]) => shape.test(typed[key]));
    const edit: Edit = Object.fromEntries(
        moved.map(([key]) => [key, key === 'cpus' ? typed[key] : `${typed[key]}G`]),
    );
    return (
        <form
            className="sizing"
            onSubmit={(event) => {
                event.preventDefault();
                if (isRight) {
                    changing.ask('size', { edit, title: 'Change the size' });
                }
            }}
        >
            {FIELDS.map(([key, label], at) => (
                <label className="fld" key={key}>
                    <span>{label}</span>
                    <input
                        {...AS_TYPED}
                        autoFocus={at === 0}
                        inputMode="numeric"
                        onChange={(event) => {
                            setTyped({ ...typed, [key]: event.target.value.trim() });
                        }}
                        value={typed[key]}
                    />
                </label>
            ))}
            <div className="acts">
                <Button press={changing.close} weight="quiet">
                    Cancel
                </Button>
                <button className="btn" disabled={!isRight} type="submit">
                    See what changes
                </button>
            </div>
        </form>
    );
}
