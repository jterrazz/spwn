import type { ReactElement } from 'react';

import { Icon } from '../../parts/icons.tsx';
import type { Tile } from './post.ts';

function percent(share: number): string {
    return `${String(Math.max(0, Math.min(1, share)) * 100)}%`;
}

// invariant: a tile not measured says so in its sentence alone: no figure, no bar, never a zero or a dash.
export function SummaryTile({
    aged,
    open,
    tile,
    title,
}: {
    readonly aged: string | undefined;
    readonly open: () => void;
    readonly tile: Tile;
    readonly title: string;
}): ReactElement {
    return (
        <button className="stile" onClick={open} type="button">
            <span className="sth">
                <b>{title}</b>
                {aged === undefined ? null : <span className="mono t3">{aged}</span>}
                <span className="chv">
                    <Icon name="chev" />
                </span>
            </span>
            {tile.measured ? (
                <>
                    <span className="fig">
                        {tile.value}
                        <small>{tile.of}</small>
                    </span>
                    <span className="sbar">
                        <b
                            className={tile.high ? 'hi' : undefined}
                            style={{ width: percent(tile.share) }}
                        />
                    </span>
                    <span className="mt">{tile.line}</span>
                </>
            ) : (
                <span className="mt">{tile.said}</span>
            )}
        </button>
    );
}
