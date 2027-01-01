import type { Admin } from '../../../../engine/system/contract/root.ts';
import { agent, pipe } from '../../../../kernel/configuration/doorway.ts';
import { door, leaf, roots, socket } from '../../../../kernel/configuration/place.ts';
import { inertOutput } from '../../../../kernel/secret/screen.ts';
import { macOS } from './machine.ts';

// value: the folder of the door from the home of the user the engine logs in as, and the user every part of it is of.
const folder = `${roots[0]}/${leaf}/${door}`;
const owner = 'admin';

// value: what a connection of a guest asks for, by the socket it came on: the calls of the engine, a session to another
// machine, or a signature of the login of one.
export type Way = 'agent' | 'engine' | 'pipe';

const sockets: readonly (readonly [Way, string])[] = [
    ['engine', socket],
    ['pipe', pipe],
    ['agent', agent],
];

// invariant: what one opening runs in the guest before it asks for the sockets: the folder is the user's alone, the
// process of sshd that held the opening before is ended, and the files it left are removed, since sshd refuses a path
// that exists and a program that dials a left file reaches nobody. A process is ended only when it is still one of
// sshd, begun at the very instant noted beside its number: a guest gives a number again. Its own is noted for the next
// opening, and the path of the engine's socket is answered.
const preparing = [
    'export LC_ALL=C; umask 077',
    `if [ -L "$HOME/$1" ]; then echo 'the folder of its door leads elsewhere' >&2; exit 1; fi`,
    'cd "$HOME" && mkdir -p "$1" && chmod 700 "$1" && cd "$1" || exit 1',
    'begun() { echo $(ps -o lstart= -p "$1" 2>/dev/null); }',
    'ssh() { case "$(ps -o comm= -p "$1" 2>/dev/null)" in *sshd*) return 0;; *) return 1;; esac; }',
    'p=; s=; if [ -f held ]; then { read -r p; read -r s; } < held; fi',
    `case "$p" in ''|*[!0-9]*) ;; *) if ssh "$p" && [ "$(begun "$p")" = "$s" ]; then kill "$p"; fi;; esac`,
    'rm -f held "$2" "$3" "$4" || exit 1',
    `p=$PPID; while [ "\${p:-1}" -gt 1 ] && ! ssh "$p"; do p=$(echo $(ps -o ppid= -p "$p")); done`,
    `if [ "\${p:-1}" -gt 1 ]; then printf '%s\\n%s\\n' "$p" "$(begun "$p")" > held; fi`,
    `printf '%s/%s\\n' "$PWD" "$2"`,
].join('\n');

export function prepare(): readonly string[] {
    return ['sh', '-c', preparing, 'sh', folder, ...sockets.map(([, name]) => name)];
}

// value: how much of what a guest wrote is said, in characters.
const most = 300;

// invariant: what a guest wrote is said on one line, its control letters drawn, and cut.
export function told(text: string): string {
    const line = text
        .slice(0, most)
        .trim()
        .replaceAll(/\s*\n\s*/gu, ' ');
    const inert = inertOutput(line).slice(2);
    return text.length > most || inert.length > most ? `${inert.slice(0, most - 1)}…` : inert;
}

// value: where the guest said the socket goes, none when it said anything but one absolute path to it, in letters that
// show.
export function placed(output: string): string | undefined {
    const path = output.replace(/\n$/u, '');
    return path.startsWith('/') &&
        path.endsWith(`/${folder}/${socket}`) &&
        !/[\p{Cc}\p{Cf}\p{Zl}\p{Zp}]/u.test(path)
        ? path
        : undefined;
}

// value: each way through the door with the path of its socket, beside the engine's own.
export function ways(path: string): readonly (readonly [Way, string])[] {
    const at = path.slice(0, -socket.length);
    return sockets.map(([way, name]) => [way, `${at}${name}`]);
}

// value: the words that read who owns the folder and each socket, their modes and what each is.
export function readBack(system: string, path: string): readonly string[] {
    const format = system === macOS ? ['-f', '%Su %Lp %HT'] : ['-c', '%U %a %F'];
    return [
        'stat',
        ...format,
        path.slice(0, -socket.length - 1),
        ...ways(path).map(([, at]) => at),
    ];
}

// value: what differs in what was read back, none when the folder and its sockets are the user's alone.
export function differs(output: string): string | undefined {
    const [folderRead = '', ...read] = output.trim().toLowerCase().split('\n');
    if (folderRead !== `${owner} 700 directory`) {
        return `its folder in the machine reads \`${told(folderRead)}\``;
    }
    const wrong = sockets.findIndex((_one, at) => read[at] !== `${owner} 600 socket`);
    return wrong === -1
        ? undefined
        : `its ${sockets[wrong]?.[1]} in the machine reads \`${told(read[wrong] ?? '')}\``;
}

// value: the step that reads what the guest's sshd allows, which needs its host keys, so its superuser.
export const allowed: Admin = {
    command: {
        args: ['-T', '-C', `user=${owner},host=localhost,addr=127.0.0.1`],
        program: '/usr/sbin/sshd',
    },
    does: 'read what the SSH server of the machine allows',
};

const refusing: readonly (readonly [setting: string, open: readonly string[]])[] = [
    ['disableforwarding', ['no']],
    ['allowstreamlocalforwarding', ['yes', 'all', 'remote']],
    ['allowtcpforwarding', ['yes', 'all', 'remote']],
];

// value: the setting of the guest's sshd that refuses the socket, none when none it said does.
export function forbidden(output: string): string | undefined {
    const said = output.toLowerCase().split('\n');
    for (const [setting, open] of refusing) {
        const line = said.find((one) => one.startsWith(`${setting} `));
        if (line !== undefined && !open.includes(line.slice(setting.length + 1).trim())) {
            return `the SSH server of the machine forbids it: \`${told(line)}\``;
        }
    }
    return undefined;
}

// value: the next opening waits twice as long after each that failed in a row, from a second to five minutes.
export function waitAfter(failed: number): number {
    return Math.min(1000 * 2 ** Math.max(failed - 1, 0), 300_000);
}
