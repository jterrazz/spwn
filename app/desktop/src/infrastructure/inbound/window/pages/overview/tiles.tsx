import type { ReactElement } from 'react';

import { Icon } from '../../parts/icons.tsx';
import type { Tile } from './post.ts';

function percent(share: number): string {
    return `${String(Math.max(0, Math.min(1, share)) * 100)}%`;
}

// invariant: a tile not measured draws a dash for its figure and its line, and an empty bar, never a zero.
export function SummaryTile({
    open,
    tile,
    title,
}: {
    readonly open: () => void;
    readonly tile: Tile;
    readonly title: string;
}): ReactElement {
    return (
        <button className="stile" onClick={open} type="button">
            <span className="sth">
                <b>{title}</b>
                <span className="chv">
                    <Icon name="chev" />
                </span>
            </span>
            {tile.measured ? (
                <span className="fig">
                    {tile.value}
                    <small>{tile.of}</small>
                </span>
            ) : (
                <span className="fig">—</span>
            )}
            <span className="sbar">
                <b
                    className={tile.measured && tile.high ? 'hi' : undefined}
                    style={{ width: percent(tile.measured ? tile.share : 0) }}
                />
            </span>
            <span className="mt">{tile.measured ? tile.line : '—'}</span>
        </button>
    );
}
