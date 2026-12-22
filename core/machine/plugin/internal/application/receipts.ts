import type { Machine, Ran } from '../../../../extension/machine.ts';
import type { Context } from '../../../../kernel/confirmation/context.ts';
import type { Install } from '../../contract/documents.ts';
import type { Exact } from './exact.ts';

// invariant: success can mean already installed. An unrecognized or missing summary grants no receipt.
export function installedBy(exact: Exact, ran: Ran, update: boolean): boolean {
    const { name, version, way } = exact;
    const lines = [ran.output, ran.errors ?? ''].join('\n').split(/\r?\n/u);
    if (way === 'apt') {
        const unpack = `Unpacking ${name} (${version})`;
        const plain = lines.map((line) => line.replace(/(?<=^Unpacking [^ :]+):\S+/u, ''));
        return plain.some(
            (line) => line === `${unpack} ...` || (update && line.startsWith(`${unpack} over (`)),
        );
    }
    if (way === 'cask') {
        const summary = `${name} was successfully ${update ? 'upgraded' : 'installed'}!`;
        return lines.some((line) => line === summary || line.endsWith(` ${summary}`));
    }
    return lines.some((line) => {
        const keg = line.split(`/Cellar/${name}/`)[1] ?? '';
        return /^[^/:]+: [0-9,]+ files?\b/u.test(keg);
    });
}

// invariant: neither a version, an integer install time nor a reusable inode alone identifies a copy.
const dollar = '$';
const apt = [
    `row=$(dpkg-query -W -f='${dollar}{binary:Package} ${dollar}{Version}\\n' "$2")`,
    'set -- "$2" $row',
    `[ "$#" = 3 ] && [ "${dollar}{2%%:*}" = "$1" ] || exit 1`,
    'file="/var/lib/dpkg/info/$2.list"',
    'test -f "$file" && test -r "$file" || exit 1',
    'echo "$3"',
    'stat -c "%d:%i:%z" -- "$file"',
].join('\n');

const homebrew = [
    'if [ "$1" = cask ]; then',
    '    root=$(brew --caskroom)',
    '    file="$root/$2/.metadata/INSTALL_RECEIPT.json"',
    'else',
    '    root=$(brew --cellar)',
    '    set -- "$root/$2"/*',
    '    test "$#" = 1',
    '    file="$1/INSTALL_RECEIPT.json"',
    'fi',
    'test -f "$file" && test ! -L "$file" || exit 1',
    '/usr/bin/plutil -extract time raw -expect integer -o - "$file"',
    '/usr/bin/stat -f "%d:%i:%.9Fc" "$file"',
].join('\n');

export async function copyOf(
    context: Context,
    machine: Machine,
    way: string,
    name: string,
): Promise<string | undefined> {
    const script = way === 'apt' ? apt : homebrew;
    const ran = await machine
        .run(context, '/bin/sh', '-ec', script, 'sh', way, name)
        .catch(() => undefined);
    const id = ran?.output.trim() ?? '';
    return ran?.exit === 0 && /^[\w.+~:-]+\n\d+:\d+:[\d.:+ -]+$/u.test(id) ? id : undefined;
}

const commands = {
    apt: { repair: 'sudo apt-get remove' },
    brew: { repair: 'brew uninstall --formula' },
    cask: { repair: 'brew uninstall --cask' },
};

function manual(way: string, name: string): string {
    if (way !== 'apt' && way !== 'brew' && way !== 'cask') {
        return 'no receipt';
    }
    return `no receipt. To remove it yourself, run \`${commands[way].repair} ${name}\``;
}

export function legacy(record: Install | undefined): readonly string[] {
    if (!record || record.receipts) {
        return [];
    }
    return record.added.map(
        (name) => `${record.plugin}: leave ${name} on removal, ${manual(record.way, name)}`,
    );
}

export async function leftBecause(
    context: Context,
    machine: Machine,
    record: Install,
    name: string,
): Promise<string | undefined> {
    const receipt = record.receipts?.find((one) => one.name === name);
    if (!receipt) {
        return manual(record.way, name);
    }
    const now = await copyOf(context, machine, record.way, name);
    if (now === undefined) {
        return 'the installed copy is missing or its receipt is unreadable';
    }
    return now === receipt.copy ? undefined : 'the installed copy changed';
}
