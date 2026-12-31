import { amend } from '../../amend.ts';
import type { Change } from '../../amend.ts';

export function add(key: string, item: string, beside?: Readonly<Record<string, string>>): Change {
    return { by: 'name', does: 'add', item, key, ...(beside === undefined ? {} : { beside }) };
}

export function drop(key: string, item: string): Change {
    return { by: 'name', does: 'drop', item, key };
}

export function set(path: string, value: number | string): Change {
    const [first = '', second] = path.split('.');
    return second === undefined
        ? { does: 'set', key: first, value }
        : { does: 'set', key: second, value, within: first };
}

export function changed(raw: string, change: Change): string {
    const said = amend(raw, change);
    return said.kind === 'amended'
        ? said.text
        : `${said.refusal}:${String(said.line)}: ${said.says}`;
}

export function replaced(raw: string, from: string, to: string): string {
    expect(raw.split(from)).toHaveLength(2);
    return raw.replace(from, () => to);
}
