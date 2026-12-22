import type { Ran } from '../../../../../extension/machine.ts';

export function poured(kind: string, name: string, verb: string): Ran {
    const output =
        kind === 'cask'
            ? `🍺  ${name} was successfully ${verb === 'upgrade' ? 'upgraded' : 'installed'}!\n`
            : `🍺  /opt/homebrew/Cellar/${name}/1.0: 1 file\n`;
    return { exit: 0, output };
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
        const key = `${way === 'brew' ? 'formula' : way}:${name}`;
        if (!this.has(key)) {
            return { exit: 1, output: '' };
        }
        const inode = this.#inodes.get(key);
        const id = (/stat -[cf] "(?<format>[^"]+)"/u.exec(body)?.groups?.format ?? '')
            .replace('%d', String(this.device))
            .replace('%i', String(inode))
            .replace(/%\.9(?:Z|Fc)/u, '1700000000.123456789')
            .replace('%z', `2023-11-14 22:13:20.123456789 ${this.zone}`);
        const time = way === 'apt' ? '1.0' : '1700000000';
        return { exit: 0, output: `${time}\n${id}\n` };
    }
}
