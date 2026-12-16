import { oneOf, same, shaped } from './reading.ts';
import type { Answered, Reading } from './reading.ts';

// outside: `sysadminctl -screenLock status` prints `screenLock delay is 300 seconds`, `screenLock delay is immediate`
// or `screenLock is off`, on either stream.
const lockDelay = /screenLock delay is (?<delay>\d+|immediate)/u;

function delayOf(value: string): number {
    if (value === 'off') {
        return Number.POSITIVE_INFINITY;
    }
    if (value === 'immediate') {
        return 0;
    }
    const count = Number.parseInt(value, 10);
    return value.endsWith('m') ? count * 60 : count;
}

// value: a laptop's idle time includes the active wait before display sleep. A desktop counts only
// the password delay after sleep, even when its display stays on.
function idleTime(sources: Answered | undefined, active: Answered | undefined): number | undefined {
    if (sources?.exit !== 0) {
        return;
    }
    if (!sources.output.includes('Battery Power:')) {
        return sources.output.includes('AC Power:') ? 0 : undefined;
    }
    if (active?.exit !== 0) {
        return;
    }
    const minutes = /^\s*displaysleep\s+(?<minutes>\d+)\b/mu.exec(active.output)?.groups?.minutes;
    if (minutes === undefined) {
        return;
    }
    return minutes === '0' ? Number.POSITIVE_INFINITY : Number.parseInt(minutes, 10) * 60;
}

// invariant: the screen locks soon enough when its delay is at most the one expected; `off` is met by any.
export const screenLock: Reading = {
    accepts: shaped(
        /^(?:off|immediate|[1-9]\d*[ms])$/u,
        '`off`, `immediate`, or a delay as `5m` or `90s`',
    ),
    asks: [
        ['sysadminctl', '-screenLock', 'status'],
        ['pmset', '-g', 'custom'],
        ['pmset', '-g'],
    ],
    meets: (have, want) => delayOf(have) <= delayOf(want),
    value: ([lock, sources, active]) => {
        const printed = lock?.output ?? '';
        const delay = lockDelay.exec(printed)?.groups?.delay;
        if (delay === undefined) {
            return printed.includes('screenLock is off') ? 'off' : undefined;
        }
        const idle = idleTime(sources, active);
        if (idle === undefined) {
            return;
        }
        const seconds = idle + delayOf(delay);
        if (!Number.isFinite(seconds)) {
            return 'off';
        }
        if (seconds === 0) {
            return 'immediate';
        }
        return seconds % 60 === 0 ? `${seconds / 60}m` : `${seconds}s`;
    },
};

// outside: `systemsetup -getremotelogin` prints `Remote Login: On` only with admin rights; as the user it exits 0
// with its refusal, and `launchctl print-disabled system`, readable by anyone, lists `"com.openssh.sshd" => enabled`
// or `disabled` (`false` or `true` before macOS 13). A system that lists no line for sshd never turned it on.
const sshd = /"com\.openssh\.sshd" => (?<state>enabled|disabled|true|false)/u;

export const remoteLogin: Reading = {
    accepts: oneOf('on', 'off'),
    asks: [
        ['systemsetup', '-getremotelogin'],
        ['launchctl', 'print-disabled', 'system'],
    ],
    meets: same,
    value: ([setup, disabled]) => {
        const printed = setup?.exit === 0 ? setup.output : '';
        if (printed.includes('Remote Login: On')) {
            return 'on';
        }
        if (printed.includes('Remote Login: Off')) {
            return 'off';
        }
        if (disabled?.exit !== 0) {
            return;
        }
        const state = sshd.exec(disabled.output)?.groups?.state;
        return state === 'enabled' || state === 'false' ? 'on' : 'off';
    },
};

// invariant: the key is looked for by its name alone; no byte of it is read. Its path is handed to the shell named from
// the root as an argument, as a path is probed (`pathProbe`, plan amendment 204): a read runs before any consent, so
// it never takes a `sh` the PATH finds first.
export const sshKey: Reading = {
    accepts: oneOf('present', 'absent'),
    asks: [
        [
            '/bin/sh',
            '-c',
            'test -f "$HOME/$1" && echo present || echo absent',
            'sh',
            '.ssh/id_ed25519',
        ],
    ],
    meets: same,
    value: ([key]) => {
        const printed = (key?.output ?? '').trim();
        return printed === 'present' || printed === 'absent' ? printed : undefined;
    },
};

// invariant: the firewall is inspected as the user. A refusal or an unfamiliar state never asks for root.
export const firewallState: Reading = {
    accepts: oneOf('on'),
    asks: [['/usr/libexec/ApplicationFirewall/socketfilterfw', '--getglobalstate']],
    meets: same,
    value: ([answer]) => {
        if (answer?.exit !== 0) {
            return;
        }
        const state = /\(State = (?<state>[012])\)/u.exec(answer.output)?.groups?.state;
        return state === undefined ? undefined : state === '0' ? 'off' : 'on';
    },
};
