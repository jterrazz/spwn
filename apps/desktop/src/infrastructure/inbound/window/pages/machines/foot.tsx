import type { ReactElement } from 'react';

import { asOf } from '../../../../../application/fleet/said.ts';
import type { Row } from './rows.ts';

// value: when the oldest figure of the Load column that is no longer current was read, and of which machine when the
// value: others are. A machine that does not run has no load, and its disk is the one it stopped with.
export function loadedOf(
    rows: readonly Pick<Row, 'load' | 'name'>[],
    now: number,
): string | undefined {
    const measured = rows.filter(({ load }) => load.cpu !== undefined || load.memory !== undefined);
    const old = measured.flatMap(({ load, name }) => {
        const reads = [load.cpu?.read, load.memory?.read].filter((at) => at !== undefined);
        return reads.length === 0 ? [] : [{ at: Math.min(...reads), name }];
    });
    const [first] = old;
    if (first === undefined) {
        return undefined;
    }
    const date = asOf(Math.min(...old.map(({ at }) => at)), now, 'block');
    if (old.length === measured.length) {
        return `Load ${date}`;
    }
    return `Load of ${old.length === 1 ? first.name : `${String(old.length)} machines`} ${date}`;
}

// value: what the figures above were read at, said once under them, and nothing while they are current.
export function Foot({
    checked,
    now,
    rows,
}: {
    readonly checked: string | undefined;
    readonly now: number;
    readonly rows: readonly Row[];
}): null | ReactElement {
    const said = [loadedOf(rows, now), checked].filter((one) => one !== undefined);
    return said.length === 0 ? null : <p className="mono t3 aged">{said.join(' · ')}</p>;
}
