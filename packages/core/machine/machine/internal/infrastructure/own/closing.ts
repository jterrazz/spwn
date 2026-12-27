import type { Admin, Authorized } from '../../../../../engine/system/contract/root.ts';
import type { Context } from '../../../../../kernel/confirmation/context.ts';
import { roomy } from './roomy.ts';

// value: a step run as root in a guest running macOS by the shell macOS ships, its script fixed here: nothing of the
// input is in it, and no password Spwn makes is a word of a command.
export const script = (does: string, text: string, ...words: readonly string[]): Admin => ({
    command: { args: ['-c', text.trim(), ...words], program: '/bin/sh' },
    does,
});

// invariant: a start writes again only what is not there already, so a guest whose disk is full loses none of it.
//
// value: the password sign-in of a guest's sshd turned off, whatever the password is. The first value sshd reads wins,
// and it reads the files of that folder in the order of their names, before its own.
export const barred = script(
    'turn password sign-in off in its sshd, so a key alone signs in',
    String.raw`
umask 022
at=/etc/ssh/sshd_config.d/000-spwn.conf
says=$(printf '%s\n' 'PasswordAuthentication no' 'KbdInteractiveAuthentication no')
[ "$(/bin/cat "$at" 2>/dev/null)" = "$says" ] || printf '%s\n' "$says" > "$at"
`,
);

// value: what the guest's sshd answers of its own settings for `admin`: exit 0 only when no password signs in.
export const heard = script(
    'read back that its sshd takes no password',
    String.raw`
said=$(/usr/sbin/sshd -T -C user=admin,host=localhost,addr=127.0.0.1) || exit 2
printf '%s\n' "$said" | /usr/bin/grep -qi '^passwordauthentication no$' || exit 3
printf '%s\n' "$said" | /usr/bin/grep -qi '^kbdinteractiveauthentication no$' || exit 3
`,
);

// value: what the scripts of a closing share. `held` keeps the password Spwn made, and `opens` and `public` answer 0 or 1
// only on macOS's own word, 2 for anything else, which proves nothing: an account macOS holds locked after wrong
// passwords answers `eDSServiceUnavailable` to every password, never the refusal `eDSAuthFailed`. `single` leaves one
// record of the password, `change` changes it from the one given, and `follow` has the automatic session open with it. `signed` prints the password that session opens with. `mine` answers whether macOS signs `admin` in by
// itself: 0 yes, 1 no, 2 when its setting could not be read, which is never taken for a no. `masked` writes `$new` as
// macOS keeps the password of that session: masked by its fixed key of eleven bytes, ended by zeros up to a multiple of
// twelve.
export const shared = String.raw`
umask 077
held=/var/db/spwn/secret
untold=/var/db/spwn/untold
kept=/etc/kcpassword
busy=2
judged() {
    case $said in
        '') return 0 ;;
        *eDSAuthFailed*) return 1 ;;
        *eDSServiceUnavailable*) busy=4 ;;
    esac
    return 2
}
opens() {
    said=$(printf 'authonly admin %s\nquit\n' "$1" | /usr/bin/dscl -q . 2>&1) || said="none $said"
    judged
}
public() {
    said=$(/usr/bin/dscl . -authonly admin admin 2>&1) && return 0
    said="none $said"
    judged
}
single() {
    case $(/usr/bin/dscl . -read /Users/admin AuthenticationAuthority 2>/dev/null) in
        *';SecureToken;'*) ;;
        *)
            /bin/sync
            return
            ;;
    esac
    /usr/bin/dscl . -delete /Users/admin ShadowHashData > /dev/null 2>&1
    case $(/usr/bin/dscl . -read /Users/admin ShadowHashData 2>&1) in
        *'No such key'*) /bin/sync ;;
        *) return 1 ;;
    esac
}
mine() {
    at=/Library/Preferences/com.apple.loginwindow
    if user=$(/usr/bin/defaults read $at autoLoginUser 2>/dev/null); then
        [ "$user" = admin ]
        return
    fi
    case $(/usr/bin/defaults read $at autoLoginUser 2>&1) in
        *'does not exist'*) [ -e "$kept" ] ;;
        *) return 2 ;;
    esac
}
masked() {
    long=$(($(printf '%s' "$new" | /usr/bin/wc -c)))
    at=0
    while [ "$at" -lt $(((long / 12 + 1) * 12)) ]; do
        byte=0
        if [ "$at" -lt "$long" ]; then
            byte=$(printf '%d' "'$(printf '%s' "$new" | /usr/bin/cut -c $((at + 1)))")
        fi
        set -- 125 137 82 35 210 188 221 234 163 185 31
        shift $((at % 11))
        printf "\\$(printf '%03o' $((byte ^ $1)))"
        at=$((at + 1))
    done
}
change() {
    said=$(printf 'passwd /Users/admin %s %s\nquit\n' "$1" "$new" | /usr/bin/dscl -q . 2>&1)
    why=$(printf '%s\n' "$said" | /usr/bin/grep -o 'eDS[A-Za-z]*' | /usr/bin/head -1)
    /bin/sync
}
follow() {
    masked > "$kept.spwn" && /bin/mv -f "$kept.spwn" "$kept" && /bin/sync
}
signed() {
    /usr/bin/perl -e 'local $/; @k = (125, 137, 82, 35, 210, 188, 221, 234, 163, 185, 31); $_ = <STDIN>; $i = 0; $_ = join "", map { chr(ord($_) ^ $k[$i++ % 11]) } split //; s/\0.*//s; print' < "$kept" 2>/dev/null
}
keychain() {
    printf 'set-keychain-password -o %s -p %s /Users/admin/Library/Keychains/login.keychain-db\n' "$1" "$new" |
        HOME=/Users/admin /usr/sbin/chroot -u admin / /usr/bin/security -i > /dev/null 2>&1
}
`;

// value: the most of a person's own password the command below takes: what dscl and security read as one word.
const plain = 'A-Za-z0-9._+=@%:,/-';

// value: the command a person sets the password of `admin` by, laid in the guest: it changes the account, the automatic
// session and the login keychain together, from the password Spwn made or the one that session holds, and forgets it.
const own = String.raw`#!/bin/sh
# Laid by Spwn: sets a password of your own for the user admin of this machine.
[ "$(/usr/bin/id -u)" = 0 ] || { echo 'Only root sets it: run it as Spwn says it.'; exit 1; }
${shared.trim()}
asked() {
    printf '%s' "$1" >&2
    /bin/stty -echo 2>/dev/null
    IFS= read -r word
    /bin/stty echo 2>/dev/null
    echo >&2
    printf '%s' "$word"
}
trap '/bin/stty echo 2>/dev/null' EXIT
mine
signs=$?
[ "$signs" = 2 ] && { echo 'macOS did not say who it signs in by itself. Nothing was changed.'; exit 1; }
now=$(/bin/cat "$held" 2>/dev/null)
[ -n "$now" ] && opens "$now" || now=$(signed)
[ -n "$now" ] && opens "$now" || now=$(asked 'The password it has now: ')
[ -n "$now" ] && opens "$now" || { echo 'That is not its password. Nothing was changed.'; exit 1; }
new=$(asked 'Your new password: ')
case $new in
    admin) echo 'That is the public one. Nothing was changed.'; exit 1 ;;
    '' | *[!${plain}]*) echo 'Use letters, digits and . _ + = @ % : , / - alone. Nothing was changed.'; exit 1 ;;
esac
[ "$(asked 'Once more: ')" = "$new" ] || { echo 'The two differ. Nothing was changed.'; exit 1; }
trap '' HUP INT TERM
printf '%s' "$new" > "$held" && single || { echo 'Nothing was changed.'; exit 1; }
change "$now"
if ! opens "$new"; then
    printf '%s' "$now" > "$held"
    echo "macOS refused it: $why"
    exit 1
fi
if [ "$signs" = 0 ]; then follow || exit 1; fi
keychain "$now"
/bin/sync
/bin/rm -f "$held"
echo 'The password of admin is yours now.'
`;

// value: where that command is laid in the guest.
export const ownPassword = '/var/db/spwn/password';

export const laid = script(
    'lay the command its owner sets a password of admin by',
    `umask 022
[ "$(/bin/cat ${ownPassword} 2>/dev/null)" = "$(printf '%s' "$1")" ] && exit 0
printf '%s' "$1" > ${ownPassword}.spwn && /bin/chmod 755 ${ownPassword}.spwn && /bin/mv -f ${ownPassword}.spwn ${ownPassword}`,
    'sh',
    own,
);

// invariant: macOS keeps the password of an account with a SecureToken twice, in its Secure Enclave and as its
// `ShadowHashData`. A change writes both, and a cut can lose the second alone: macOS then opens the account with the
// former password and refuses every change of it, for good. So the hash is deleted first, and the deletion is on the
// disk before the change: one record is left, whole at any instant. Deleting the hash alone closes nothing, as the
// Enclave still answers: the password is changed, by the old one. The new one is made in the guest and reaches dscl by
// its input, never as a word another process could read.
//
// invariant: the whole closing is this one script, run again from its first line whatever a cut left, and what stops
// the host stops nothing in the middle of it. The new password is on the disk, for root alone, before anything takes
// it. What macOS signs `admin` in by, `/etc/kcpassword`, is written just before the account changes, and put back if
// macOS refuses the change. A password Spwn did not make, the one of a person, is left as it is, and what Spwn held is
// dropped only on macOS's word that it opens nothing.
//
// invariant: nothing of it begins on a disk that has no room for all of it, so none ends the closing in its middle.
//
// invariant: macOS counts wrong passwords, so the public one is tried once, and once more only after a change; the last
// one tried is the right one.
//
// value: exit 0 only when macOS refused the public password at the end, 3 when it still opens the account, 4 when macOS
// holds the account locked, 5 when macOS did not say whether it signs `admin` in by itself, 2 for any other answer. It
// prints `session` when it wrote what that session opens with, and `untold` while no lockdown that ended has said that
// the password is Spwn's.
export const closed = script(
    'give its user admin a random password, so the public one of its image opens nothing, and try the public one',
    String.raw`
${shared.trim()}
${roomy.trim()}
trap '' HUP INT TERM
had=$(/bin/cat "$held" 2>/dev/null)
new=$had
changed=
public
was=$?
if [ "$was" = 0 ]; then
    roomy || exit 1
    mine
    signs=$?
    [ "$signs" = 2 ] && exit 5
    if [ -z "$had" ]; then
        new=$(/usr/bin/openssl rand -hex 16)
        case $new in ????????????????????????????????) ;; *) exit 1 ;; esac
        printf '%s' "$new" > "$held.spwn" && /bin/mv -f "$held.spwn" "$held" || exit 1
    fi
    : > "$untold" && single || exit 1
    if [ "$signs" = 0 ]; then follow || exit 1; fi
    if [ -z "$had" ] || ! opens "$new"; then change admin; fi
    public
    was=$?
    if [ "$was" = 0 ]; then
        new=admin
        if [ "$signs" = 0 ]; then follow; fi
        printf '%s\n' "$why" >&2
        exit 3
    fi
    changed=1
    if [ "$signs" = 0 ]; then echo session; fi
fi
[ "$was" = 2 ] && exit "$busy"
[ -z "$new" ] && exit 0
opens "$new"
case $? in
    1)
        [ -n "$changed" ] && exit 2
        /bin/rm -f "$held" "$untold"
        exit 0
        ;;
    2) exit "$busy" ;;
esac
if ! masked | /usr/bin/cmp -s - "$kept"; then
    mine
    case $? in
        0) follow && echo session || exit 1 ;;
        2) exit 5 ;;
    esac
fi
/bin/rm -f "$kept.spwn"
if [ -e "$untold" ]; then
    if mine; then keychain admin; fi
    echo untold
fi
exit 0
`,
);

// value: what a closing did: whether it wrote what the automatic session opens with, and whether the change of password
// is still to be said.
export type Closed = { readonly session: boolean; readonly untold: boolean };

// invariant: a guest is closed only once it tried the public password itself and macOS refused it, whatever marker it
// holds.
export async function shut(context: Context, authorized: Authorized): Promise<Closed> {
    const ran = await authorized.run(context, closed.command);
    const why = ran.errors.trim() === '' ? '' : `: macOS said ${ran.errors.trim()}`;
    if (ran.exit === 3) {
        throw new Error(
            `its user admin still opens with the public password of its image, so it is not locked down${why}`,
        );
    }
    if (ran.exit === 4) {
        throw new Error(
            'macOS holds its user admin locked for some minutes after wrong passwords, so nothing says that the public password of its image is refused: start it again in five minutes',
        );
    }
    if (ran.exit === 5) {
        throw new Error(
            'macOS did not say whether it signs admin in by itself, so its password was left as it was and it is not locked down',
        );
    }
    if (ran.exit !== 0) {
        throw new Error(
            `nothing says that the public password of its image is refused, so it is not locked down: the closing answered exit ${String(ran.exit)}${why}`,
        );
    }
    const said = ran.output.trim().split(/\s+/u);
    return { session: said.includes('session'), untold: said.includes('untold') };
}
