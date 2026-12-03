import { mkdirSync, mkdtempSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

// value: a folder made for one proof and a folder beside it that holds what the first must never give: the store
// holds `plugins/ok.yaml`, a link to the secret beside it, a link to the folder that holds it, and a file of its root.
export type Held = {
    readonly outside: string;
    readonly root: string;
    readonly remove: () => void;
};

export function held(): Held {
    const base = mkdtempSync(join(tmpdir(), 'spwn-store-'));
    const root = join(base, 'store');
    const outside = join(base, 'outside');
    mkdirSync(join(root, 'plugins'), { recursive: true });
    mkdirSync(outside);
    writeFileSync(join(root, 'plugins', 'ok.yaml'), 'kind: plugin\n');
    writeFileSync(join(root, 'zone.yaml'), 'zone: store\n');
    writeFileSync(join(root, 'plugins', '_hidden.yaml'), 'kind: hidden\n');
    writeFileSync(join(outside, 'secret'), 'never given\n');
    symlinkSync(join(outside, 'secret'), join(root, 'plugins', 'link.yaml'));
    symlinkSync(outside, join(root, 'plugins', 'out'));
    return { outside, remove: () => rmSync(base, { force: true, recursive: true }), root };
}
