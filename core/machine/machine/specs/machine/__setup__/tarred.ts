import { lstatSync, readdirSync, readFileSync, readlinkSync } from 'node:fs';
import { join } from 'node:path';

const encoder = new TextEncoder();

function octal(value: number, width: number): string {
    return `${value.toString(8).padStart(width - 1, '0')}\0`;
}

// value: one ustar header of the proofs, a link among the kinds it writes, as a guest's own tar writes one.
function header(
    name: string,
    flag: string,
    size: number,
    more: { link?: string; mode?: number } = {},
): Uint8Array {
    const block = new Uint8Array(512);
    const field = (at: number, width: number, value: string): void => {
        block.set(encoder.encode(value).subarray(0, width), at);
    };
    field(0, 100, name);
    field(100, 8, octal(more.mode ?? 0o755, 8));
    field(108, 8, octal(0, 8));
    field(116, 8, octal(0, 8));
    field(124, 12, octal(size, 12));
    field(136, 12, octal(0, 12));
    field(148, 8, '        ');
    field(156, 1, flag);
    field(157, 100, more.link ?? '');
    field(257, 8, 'ustar\u000000');
    field(
        148,
        8,
        octal(
            block.reduce((sum, one) => sum + one, 0),
            7,
        ),
    );
    return block;
}

export function joinedBytes(parts: readonly Uint8Array[]): Uint8Array {
    const whole = new Uint8Array(parts.reduce((sum, one) => sum + one.length, 0));
    let at = 0;
    for (const one of parts) {
        whole.set(one, at);
        at += one.length;
    }
    return whole;
}

// value: a folder archived as a guest's `tar -cf - .` archives it: `./` first, each folder by its name and a slash,
// each file with its bytes, a link as the link it is.
export function tarred(root: string): Uint8Array {
    const parts: Uint8Array[] = [header('./', '5', 0, { mode: lstatSync(root).mode % 0o1000 })];
    const walk = (below: string): void => {
        for (const name of readdirSync(join(root, below)).toSorted()) {
            const inner = below === '' ? name : `${below}/${name}`;
            const at = join(root, inner);
            const held = lstatSync(at);
            if (held.isSymbolicLink()) {
                parts.push(header(`./${inner}`, '2', 0, { link: readlinkSync(at) }));
            } else if (held.isDirectory()) {
                parts.push(header(`./${inner}/`, '5', 0, { mode: held.mode % 0o1000 }));
                walk(inner);
            } else {
                const data = readFileSync(at);
                parts.push(
                    header(`./${inner}`, '0', data.length, { mode: held.mode % 0o1000 }),
                    data,
                    new Uint8Array((512 - (data.length % 512)) % 512),
                );
            }
        }
    };
    walk('');
    parts.push(new Uint8Array(1024));
    return joinedBytes(parts);
}
