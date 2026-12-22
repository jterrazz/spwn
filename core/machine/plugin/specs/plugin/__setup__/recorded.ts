import { source } from '../../../internal/application/source.ts';
import type { World } from './world.adapter.ts';

const encoder = new TextEncoder();

// value: the receipts of the copies a machine holds now, as an install of Spwn's takes them.
function receiptsOn(dev: World, way: string, names: readonly string[]) {
    return names.map((name) => {
        const read = ['/bin/sh', '-ec', 'stat -c "%i:%.9Z"', 'sh', way, name];
        return { copy: dev.held.receipt(read)?.output.trim() ?? '', name };
    });
}

// value: the record of an install on dev, by the way and of the names given, still begun when said, with the receipts
// of the copies a machine holds when one is given.
export function recordedAs(
    plugin: string,
    text: string,
    held: {
        readonly way: string;
        readonly names: readonly string[];
        readonly version?: string;
        readonly begun?: boolean;
        readonly on?: World;
    },
): string {
    return JSON.stringify({
        added: held.names,
        ...(held.begun === true ? { begun: true } : {}),
        kind: 'install',
        machine: 'dev',
        names: held.names,
        plugin,
        ...(held.on === undefined ? {} : { receipts: receiptsOn(held.on, held.way, held.names) }),
        source: source(encoder.encode(text), []),
        way: held.way,
        ...(held.version === undefined
            ? {}
            : { versions: held.names.map((name) => ({ name, version: held.version })) }),
    });
}
