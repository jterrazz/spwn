import type { Check, Drift, Extra, Fix } from '../../../application/fleet/model.ts';
import { EXTRA, FILES, FOUND } from './data.ts';
import type { Raw, RawFile } from './data.ts';
import type { Instants, Mutable } from './state.ts';

type Declared = { readonly area: string; readonly check: string; readonly fix: Fix; readonly id: string; readonly name: string; readonly want: string };

export function fileOf(id: string): RawFile {
    return FILES.find((one) => one.id === id) ?? (FILES[0] as RawFile);
}

// value: what a Machinefile declares on a machine of a kind: each setting with the check that proves it and how it is
// value: fixed (demo v9, data.js `declaredMF`).
function declaredOf(file: RawFile, kind: Raw['kind']): readonly Declared[] {
    const all: Declared[] = [];
    const s = (area: string, id: string, name: string, want: string, check: string, fix: Fix): void => {
        all.push({ area, check, fix, id, name, want });
    };
    if (file.sys === 'macos') {
        s('Security', 'filevault', 'FileVault', 'On', 'fdesetup status', { where: 'System Settings › Privacy & Security › FileVault' });
        s('Security', 'firewall', 'Firewall', 'On, stealth mode', 'socketfilterfw --getglobalstate', { where: 'System Settings › Network › Firewall' });
        s('Security', 'login', 'Remote login', 'Key only', 'sshd -T', { verb: 'Apply' });
        s('Security', 'gatekeeper', 'Gatekeeper', 'On', 'spctl --status', { where: 'System Settings › Privacy & Security' });
        s('System', 'updates', 'macOS updates', 'Installed within 7 days', 'softwareupdate --list', { where: 'System Settings › General › Software Update' });
    } else {
        s('Security', 'encryption', 'Disk encryption', 'On', 'cryptsetup status', { verb: 'Rebuild' });
        s('Security', 'firewall', 'Firewall', 'Tailnet only', 'ufw status', { verb: 'Apply' });
        s('Security', 'login', 'Sign-in', 'SSH key only', 'sshd -T', { verb: 'Apply' });
        s('System', 'updates', 'Security updates', 'Automatic', 'unattended-upgrades --dry-run', { verb: 'Apply' });
    }
    if (kind === 'host') {
        s('System', 'awake', 'Stays awake', 'While machines run', 'pmset -g assertions', { tab: 'awake', where: 'its Keep awake tab' });
        s('System', 'diskfree', 'Free disk', 'At least 15 %', 'df -h /', { verb: 'Free space' });
    }
    for (const [name, version] of file.progs) {
        s('Programs', `p:${name}`, name, version, `${name.toLowerCase().split(' ')[0] ?? name} --version`, { verb: 'Apply' });
    }
    for (const [id, name] of file.acc) {
        s('Accounts', id === 'github' ? 'github' : `acct:${id}`, name, 'Signed in, from the vault', id === 'github' ? 'gh auth status' : `spwn accounts status ${id}`, { verb: 'Sign in' });
    }
    for (const [id, name, want, check] of file.work ?? []) {
        s('Its work', `w:${id}`, name, want, check, { verb: 'Apply' });
    }
    return all;
}

// invariant: a device is read when it answers; a machine when its device answers and it is stopped or its agent
// answers.
export function readable(state: Mutable, id: string): boolean {
    const machine = state.machines[id];
    if (machine === undefined) {
        return false;
    }
    if (machine.kind === 'host') {
        return machine.reach === 'ok';
    }
    const host = state.machines[machine.host ?? ''];
    return host?.reach === 'ok' && (machine.vm === 'stopped' || machine.agent === 'ok');
}

function fixed(state: Mutable, id: string, declared: Declared): boolean {
    return (
        (declared.id === 'github' && state.signed) ||
        (declared.area === 'Programs' && (state.fixedProg[id] ?? []).includes(declared.name)) ||
        (declared.id === 'diskfree' && state.freed)
    );
}

// value: every declared setting of a machine and what its check found (demo v9, data.js `checks`).
export function checksOf(state: Mutable, at: Instants, id: string): readonly Check[] {
    const machine = state.machines[id];
    if (machine === undefined) {
        return [];
    }
    const ok = readable(state, id);
    const checking = state.checking[id];
    return declaredOf(fileOf(machine.mf), machine.kind).map((declared) => {
        const found = FOUND[`${id}:${declared.id}`];
        const failing = found !== undefined && !fixed(state, id, declared) && !state.calm;
        const busy = checking !== undefined && (checking.all || checking.ids.includes(declared.id));
        const checkState = !ok ? 'unread' : busy ? 'checking' : failing ? 'fail' : 'pass';
        const fails = checkState === 'fail' && found !== undefined;
        const read = Math.max(state.readAt[id] ?? at.readPrograms, state.readAt[`${id}:${declared.id}`] ?? 0);
        return {
            area: declared.area,
            at: ok ? read : id === 'tmp-desktop1-build' ? at.silent : at.away,
            check: declared.check,
            fix: declared.fix,
            have: fails ? found.have : declared.want,
            id: declared.id,
            name: declared.name,
            state: checkState,
            want: fails && found.want !== undefined ? found.want : declared.want,
        };
    });
}

// value: the programs that differ from their declared version on a machine.
export function driftOf(state: Mutable, at: Instants, id: string): readonly Drift[] {
    return checksOf(state, at, id)
        .filter((one) => one.area === 'Programs' && one.state === 'fail')
        .map((one) => {
            const found = FOUND[`${id}:${one.id}`];
            return { have: found?.have ?? one.have, kind: found?.kind ?? 'Update', name: one.name, want: found?.want ?? one.want };
        });
}

export function extrasOf(state: Mutable, id: string): readonly Extra[] {
    return (EXTRA[id] ?? []).filter((one) => !state.extraDone.has(`${id}:${one.name}`)).map((one) => ({ have: one.have, name: one.name }));
}
