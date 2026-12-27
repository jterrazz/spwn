import {
    chmodSync,
    copyFileSync,
    existsSync,
    mkdirSync,
    mkdtempSync,
    readFileSync,
    rmSync,
    writeFileSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import type { Admin } from '../../../../../engine/system/contract/root.ts';

export const fresh = '0123456789abcdef0123456789abcdef';

// value: that password as macOS keeps the one of its automatic session: masked by its fixed key of eleven bytes, ended
// by zeros up to a multiple of twelve.
export const masked = '4db86010e689ebdd9b807e1fea3646b48cecd8908d2a4bbe6a1ab3debe8ec6df1f7d8952';

// value: a double of dscl over the two records macOS keeps of the password: `password`, its Secure Enclave's, written at
// once, and `hash`, its ShadowHashData, which is believed when it is there and is on the disk only once `sync` ran. A
// change needs the old password in both. Each wrong password is a line of `wrong`. `stuck` keeps the password; `away`
// is a directory that answers nothing, `mute` one that answers no password by its input, `both` one that takes the
// public password beside the new one, and `locked` an account macOS holds locked, which refuses the right one too.
const dscl = `#!/bin/sh
here=$(dirname "$0")
no='<dscl_cmd> DS Error: -14090 (eDSAuthFailed)'
[ -e "$here/mute" ] && [ "$2" != -authonly ] && { echo 'DS Error: -14987 (eDSServerTimeout)'; exit 0; }
echo "$*" >> "$here/words"
[ -e "$here/away" ] && { echo 'Data source (.) is not valid.'; exit 1; }
opens() {
    if [ -e "$here/hash" ]; then said=$(cat "$here/hash"); else said=$(cat "$here/password"); fi
    [ "$said" = "$1" ] || { echo "$1" >> "$here/wrong"; return 1; }
}
case "$2 $4" in
    '-read AuthenticationAuthority') echo ';ShadowHash; ;SecureToken;'; exit 0 ;;
    '-read ShadowHashData') [ -e "$here/hash" ] && echo 'ShadowHashData: 62' || echo 'No such key: ShadowHashData'; exit 0 ;;
    '-delete ShadowHashData') rm -f "$here/hash"; exit 0 ;;
esac
[ -e "$here/locked" ] && { echo 'DS Error: (eDSServiceUnavailable)'; exit 151; }
if [ "$2" = -authonly ]; then
    [ -e "$here/both" ] && exit 0
    opens "$4" && exit 0
    echo "$no"; exit 10
fi
read -r what who one two
case $what in
    authonly) opens "$one" || echo "$no" ;;
    passwd)
        if ! opens "$one" || [ "$(cat "$here/password")" != "$one" ] || [ -e "$here/stuck" ]; then echo "$no"; exit 0; fi
        printf '%s' "$two" > "$here/password"; printf '%s' "$two" > "$here/hash" ;;
esac
`;

// value: a double of sync: what is of the hash now is what a cut leaves of it.
const sync = `#!/bin/sh
here=$(dirname "$0")
if [ -e "$here/hash" ]; then cp "$here/hash" "$here/hash.disk"; else rm -f "$here/hash.disk"; fi
`;

// value: a double of defaults: the user macOS signs in by itself, a key that is not there, or a read that fails.
const defaults = `#!/bin/sh
here=$(dirname "$0")
[ -e "$here/unread" ] && { echo 'could not be read' >&2; exit 1; }
[ -s "$here/login" ] && { cat "$here/login"; exit 0; }
echo 'The domain/default pair of (loginwindow, autoLoginUser) does not exist' >&2; exit 1
`;

// value: a double of sshd over the settings its folder holds, the first value read kept, as sshd's own print says them.
const sshd = `#!/bin/sh
cat "$(dirname "$0")"/sshd_config.d/* | awk '{ k = tolower($1); if (!(k in seen)) { seen[k] = 1; print k, $2 } }'
`;

// value: a double of head: the bytes of a disk that has room, or the words of one that has none.
const head = `#!/bin/sh
[ -e "$(dirname "$0")/full" ] && { echo "head: stdout: No space left on device" >&2; exit 1; }
[ "$1" = -c ] || exec /usr/bin/head "$@"
`;

// value: what the image keeps for its automatic session: `admin`, masked.
export const stock = '1ced3f4abcbcba2ccaca4e82';

const homes: string[] = [];

// value: every folder laid, taken away.
export function cleared(): void {
    for (const home of homes.splice(0)) {
        rmSync(home, { force: true, recursive: true });
    }
}

// value: a guest laid in a folder: its programs of macOS doubles, its files beside them, and each script run by the
// shell with its paths moved there; `cut` ends the script right after the words given, as a cut of the guest does, what
// was not on its disk lost.
export type Laid = {
    readonly at: (name: string) => string;
    readonly has: (...names: readonly string[]) => readonly boolean[];
    readonly read: (name: string) => string;
    readonly run: (step: Admin, cut?: string) => readonly [exit: number, said: string];
    readonly types: (...lines: readonly string[]) => readonly [exit: number, said: string];
};

function ended(words: readonly string[], input = ''): readonly [number, string] {
    const ran = Bun.spawnSync([...words], { stdin: Buffer.from(input) });
    return [ran.exitCode ?? -1, ran.stdout.toString().trim()];
}

function laidIn(): string {
    const home = mkdtempSync(join(tmpdir(), 'closing-'));
    homes.push(home);
    mkdirSync(join(home, 'db'));
    mkdirSync(join(home, 'sshd_config.d'));
    return home;
}

export function guest(login: string): Laid {
    const home = laidIn();
    const at = (name: string): string => join(home, name);
    const program = (name: string, text: string): void => {
        writeFileSync(at(name), text);
        chmodSync(at(name), 0o755);
    };
    writeFileSync(at('sshd_config.d/100-macos.conf'), 'PasswordAuthentication yes\n');
    writeFileSync(at('password'), 'admin');
    writeFileSync(at('hash'), 'admin');
    writeFileSync(at('hash.disk'), 'admin');
    writeFileSync(at('login'), login);
    writeFileSync(at('kcpassword'), Buffer.from(stock, 'hex'));
    program('dscl', dscl);
    program('defaults', defaults);
    program('sync', sync);
    program('sshd', sshd);
    program('openssl', `#!/bin/sh\necho ${fresh}\n`);
    writeFileSync(at('screen'), 'root');
    program('stat', '#!/bin/sh\ncat "$(dirname "$0")/screen"\n');
    program('head', head);
    program('id', '#!/bin/sh\necho 0\n');
    program('stty', '#!/bin/sh\n');
    program(
        'chroot',
        '#!/bin/sh\necho "$*" >> "$(dirname "$0")/words"\ncat > "$(dirname "$0")/keychain"\n',
    );
    const moved = (text: string): string =>
        text
            .replaceAll(
                /(?:\/usr\/s?bin|\/bin)\/(?<name>dscl|openssl|defaults|chroot|sshd|id|sync|stat|stty|head)\b/gu,
                `${home}/$<name>`,
            )
            .replaceAll('/etc/ssh/sshd_config.d', at('sshd_config.d'))
            .replaceAll('/var/db/spwn', at('db'))
            .replaceAll('/etc/kcpassword', at('kcpassword'))
            .replaceAll('/etc/.spwn.room', at('room'));
    return {
        at,
        has: (...names) => names.map((name) => existsSync(at(name))),
        read: (name) => readFileSync(at(name), 'utf8'),
        run: (step, cut) => {
            const [flag = '', text = '', ...words] = step.command.args ?? [];
            if (cut !== undefined && !text.includes(cut)) {
                throw new Error(cut);
            }
            const until = cut === undefined ? text : text.replace(cut, `${cut}\nexit 9\n`);
            const ran = ended(['/bin/sh', flag, moved(until), ...words.map(moved)]);
            if (cut !== undefined) {
                rmSync(at('hash'), { force: true });
                if (existsSync(at('hash.disk'))) {
                    copyFileSync(at('hash.disk'), at('hash'));
                }
            }
            return ran;
        },
        types: (...lines) => ended(['/bin/sh', at('db/password')], `${lines.join('\n')}\n`),
    };
}

export function kept(one: Laid): string {
    return readFileSync(one.at('kcpassword')).toString('hex');
}
