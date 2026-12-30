import { script, shared } from './closing.ts';

// value: whether a guest that answers only its ssh has the automatic session of `admin` closed for want of its
// password: exit 0 only when nobody of that name is at its screen, macOS signs `admin` in by itself, and macOS's own
// word is that the password it does so with is not the account's. Any other exit supports nothing: a boot that is slow
// ends there. That password is tried once, and only when `admin` is not at the screen.
export const stale = script(
    'read whether its automatic session opens with the password of its user admin',
    String.raw`
${shared.trim()}
[ "$(/usr/bin/stat -f %Su /dev/console 2>/dev/null)" = admin ] && exit 3
mine || exit 3
now=$(signed)
[ -n "$now" ] || exit 3
opens "$now"
[ $? = 1 ] || exit 3
`,
);
