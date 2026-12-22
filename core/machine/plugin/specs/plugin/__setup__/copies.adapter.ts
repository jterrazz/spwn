import type { Ran } from '../../../../../extension/machine.ts';
import { uvName } from './uv.adapter.ts';

export function poured(kind: string, name: string, verb: string): Ran {
    const output =
        kind === 'cask'
            ? `🍺  ${name} was successfully ${verb === 'upgrade' ? 'upgraded' : 'installed'}!\n`
            : `🍺  /opt/homebrew/Cellar/${name}/1.0: 1 file\n`;
    return { exit: 0, output };
}

// value: the mark a machine of the proofs holds a package of a manager under.
function keyOf(way = '', name = ''): string {
    if (way === 'uv') {
        return `uv:${uvName(name)}`;
    }
    return `${way === 'brew' ? 'formula' : way}:${name}`;
}

// value: what the reader of a manager prints of a copy: its version or its time, then each file it reads.
function written(way: string | undefined, id: string): string {
    if (way === 'uv') {
        return `1.0\n${id}\n${id}\n1700000000 64\n`;
    }
    return `${way === 'apt' ? '1.0' : '1700000000'}\n${id}\n`;
}

// value: each install or reinstall creates new manager metadata, even at the same version
// and in the same second. Merely listing a package never changes it.
export class Copies extends Set<string> {
    // value: what a reboot and a person can change without touching a package.
    device = 7;
    zone = '+0000';
    readonly #inodes = new Map<string, number>();
    #next = 100;

    override add(key: string): this {
        this.#inodes.set(key, this.#next++);
        return super.add(key);
    }

    // value: what `brew list --versions` prints of one name it holds, at the version the proofs install it at.
    versions(argv: readonly string[]): Ran | undefined {
        const asked = /^brew list --versions --(?<kind>cask|formula) (?<name>\S+)$/u.exec(
            argv.join(' '),
        )?.groups;
        if (asked === undefined) {
            return undefined;
        }
        const { kind = '', name = '' } = asked;
        return this.has(`${kind}:${name}`)
            ? { exit: 0, output: `${name} ${kind === 'cask' ? '2.0' : '1.0'}\n` }
            : { exit: 1, output: '' };
    }

    receipt(argv: readonly string[]): Ran | undefined {
        const [shell, flags, body = '', , way, name] = argv;
        if (
            shell !== '/bin/sh' ||
            flags !== '-ec' ||
            !body.includes('stat ') ||
            name === undefined
        ) {
            return undefined;
        }
        const key = keyOf(way, name);
        // invariant: uv's reader asks uv for its folder, so it fails on a machine that lost uv.
        if (!this.has(key) || (way === 'uv' && !this.has('uv'))) {
            return { exit: 1, output: '' };
        }
        const inode = this.#inodes.get(key);
        const id = (/stat -[cf] "(?<format>[^"]+)"/u.exec(body)?.groups?.format ?? '')
            .replace('%d', String(this.device))
            .replace('%i', String(inode))
            .replace(/%\.9(?:Z|Fc)/u, '1700000000.123456789')
            .replace('%z', `2023-11-14 22:13:20.123456789 ${this.zone}`);
        return { exit: 0, output: written(way, id) };
    }
}
