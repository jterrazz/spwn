import { program } from '../../../../kernel/configuration/place.ts';
import { absent, changed, extra, item, outdated, present, unknown } from '../../contract/rows.ts';
import type { Row } from '../../contract/rows.ts';

// value: what is known of one app a plugin installs, on one machine: whether the file the machine follows names it;
// the manager Spwn's record holds it by, the name it holds it by and the version read after its install, none for an
// app Spwn did not install; whether it is seen on the machine with no record; the manager that holds or would install
// an app with no record, and the name it is asked by; the manager the file now picks for an app kept by another; the newest version its manager names, and why an
// update would leave it; why its install is not whole; what a person did by hand to what its plugin placed, and whether the plugin
// installs no app and is there by that alone; whether it is gone from the machine while its record stands; and why it could
// not be read.
export type Standing = {
    readonly handmade?: Row['handmade'];
    readonly placed?: boolean;
    readonly plugin: string;
    readonly named: boolean;
    readonly kept?: { readonly manager: string; readonly pkg: string; readonly version?: string };
    readonly seen?: boolean;
    readonly picks?: { readonly manager: string; readonly pkg: string };
    readonly moves?: string;
    readonly rewritten?: boolean;
    readonly begun?: boolean;
    readonly gone?: boolean;
    readonly latest?: string;
    readonly left?: string;
    readonly unread?: string;
};

function held(standing: Standing): Partial<Row> {
    const { kept, latest } = standing;
    if (kept === undefined) {
        return {};
    }
    return {
        manager: kept.manager,
        package: kept.pkg,
        ...(kept.version === undefined ? {} : { have: kept.version }),
        ...(latest === undefined ? {} : { latest }),
    };
}

function keptRow(standing: Standing, head: Pick<Row, 'item' | 'kind'>, on: string): Row {
    const { kept, latest, moves } = standing;
    const base = { ...head, ...held(standing) };
    if (standing.begun === true) {
        return {
            ...base,
            fix: `${program} machinefile apply${on}`,
            state: absent,
            why: 'its install did not reach its end',
        };
    }
    if (standing.gone === true) {
        return {
            ...base,
            fix: `${program} machinefile apply${on}`,
            state: absent,
            why: 'Spwn installed it, and it is on the machine no longer: its record stands, and an apply brings it back',
        };
    }
    if (moves !== undefined) {
        return {
            ...base,
            fix: 'remove it, then apply: an item moves only once removed',
            state: changed,
            why: `the file now picks ${moves}, and ${kept?.manager ?? 'another manager'} installed it`,
        };
    }
    if (standing.rewritten === true) {
        return {
            ...base,
            fix: `${program} machinefile apply${on}`,
            state: changed,
            why: 'its plugin changed since it was installed',
        };
    }
    if (latest !== undefined && kept?.version !== undefined && latest !== kept.version) {
        return standing.left === undefined
            ? { ...base, fix: `${program} machinefile update${on}`, state: outdated }
            : { ...base, state: outdated, why: `an update leaves it: ${standing.left}` };
    }
    return { ...base, state: present };
}

// value: the row of an app the file names and Spwn has no record of.
function foundRow(standing: Standing, head: Pick<Row, 'item' | 'kind'>, on: string): Row {
    const { moves, picks } = standing;
    if (standing.seen === true && moves !== undefined) {
        return {
            ...head,
            ...(picks === undefined ? {} : { manager: picks.manager, package: picks.pkg }),
            fix: 'remove it, then apply: an item moves only once removed',
            state: changed,
            why: `the file now picks ${moves === '' ? 'no manager' : moves}; ${picks?.manager ?? 'another manager'} holds it, and Spwn does not know who installed it`,
        };
    }
    if (standing.seen === true) {
        return { ...head, state: present, why: 'Spwn does not know who installed it' };
    }
    return {
        ...head,
        ...(picks === undefined ? {} : { manager: picks.manager, package: picks.pkg }),
        fix: `${program} machinefile apply${on}`,
        state: absent,
    };
}

// invariant: one row per app, in one of the six states, read in one order: what could not be read is `unknown`,
// whatever else is known; what Spwn installed and the file no longer names is `extra`; what the file names and the
// machine does not hold, or holds half installed, is `absent`; what Spwn holds otherwise than the file now asks is
// `changed`, an app found there with no record that another manager than the file picks holds included, which stays
// where it is (decided question 8); what it holds behind its manager's newest is `outdated`; everything else the file
// names is `present`, an app Spwn found there with no record of its own included, which names no manager. `on` is how a
// command of Spwn names the machine: it ends such a command alone, never a sentence that says what to do.
export function rowOf(standing: Standing, on = ''): Row {
    const { handmade } = standing;
    const head = {
        item: standing.plugin,
        kind: item,
        ...(handmade === undefined ? {} : { handmade }),
    };
    if (standing.placed === true) {
        return { ...head, state: present };
    }
    if (standing.unread !== undefined) {
        return { ...head, state: unknown, why: standing.unread };
    }
    if (!standing.named) {
        return {
            ...head,
            ...held(standing),
            fix: `${program} machinefile apply --remove${on}`,
            state: extra,
            why: 'Spwn installed it, and the file no longer names it',
        };
    }
    if (standing.kept !== undefined) {
        return keptRow(standing, head, on);
    }
    return foundRow(standing, head, on);
}
