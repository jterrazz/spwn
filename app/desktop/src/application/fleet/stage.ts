import type { Change } from './changed.ts';
import type { Preview, Ran, SignIn } from './gateway.ts';
import type { Operation } from './model.ts';

// value: the act that stopped a setup, and the sentence of the engine, word for word.
export type Failed = { readonly act: string; readonly said: string };

// value: where a setup is, in words. `signed`, the accounts the engine read as signed in since they were waited for; `unseen`, a part of the job could be read only once its computer ran; `doing`, the
// value: plugin or the step an installation is at, or the list it waits for; `differs`, how the plan parts from the one shown; `failed`, why it stopped;
// value: `other`, the checks of a ready computer that are neither in order nor an account; `awaited`, the accounts whose
// value: sign-in its owner opened and no check has read as signed in.
export type Setup = {
    readonly label: string;
    readonly busy?: true;
    readonly at?: number;
    readonly part?: number;
    readonly ready?: true;
    readonly installed?: readonly string[];
    readonly check?: true;
    readonly review?: true;
    readonly waits?: readonly SignIn[];
    readonly signed?: readonly string[];
    readonly old?: true;
    readonly left?: true;
    readonly differs?: readonly Change[];
    readonly unseen?: true;
    readonly doing?: string;
    readonly failed?: Failed;
    readonly other?: readonly string[];
    readonly awaited?: readonly string[];
};

export const awaiting = 'Running · Review the installation plan';

// value: where a setup stands on its one line: created, then started, installed and checked.
export const STAGES = { create: 0, start: 1, install: 2, check: 3 } as const;

export const preparing: Setup = {
    label: 'Preparing the installation',
    busy: true,
    at: STAGES.install,
};

const STOPPED: Readonly<Record<string, string>> = {
    'machines.start': 'The computer did not start',
    'machinefile.apply': 'The installation stopped before its end',
    'checks.run': 'The checks did not end',
};

// value: a setup an act stopped. One never sent, on an old list, or cancelled, failed at nothing.
export function failedSetup(
    act: string,
    { cancelled, old, said }: Extract<Ran, { kind: 'refused' }>,
): Setup {
    const label = STOPPED[act];
    const check = act === 'checks.run' ? { check: true as const } : {};
    return old === true || cancelled === true || label === undefined
        ? { label: said, ...check }
        : { label, failed: { act, said }, ...check };
}

// value: what an installation is at, for the step its operation runs.
export function installingAt(plan: Preview, { step }: Operation): Setup {
    const part = plan.holds?.parts[step];
    const count = plan.steps.length;
    return {
        label: `Installing ${String(step + 1)} of ${String(count)}`,
        busy: true,
        at: STAGES.install,
        part: step / count,
        ...(part ? { doing: part.plugin ?? part.says } : {}),
    };
}

type Before = Pick<Setup, 'installed' | 'signed' | 'waits'>;

// invariant: an account is signed in only when a check reads it so. One waited for that nobody could read still waits.
function accountsOf(
    {
        signed: read = [],
        unread = [],
        waits = [],
    }: NonNullable<Extract<Ran, { kind: 'done' }>['checks']>,
    before: Before,
): Pick<Setup, 'signed' | 'waits'> {
    const asked = before.waits ?? [];
    const lost = asked
        .filter(({ name }) => unread.includes(name))
        .map((one) => ({ ...one, unknown: true as const }));
    const known = new Set([...(before.signed ?? []), ...asked.map(({ name }) => name)]);
    return {
        signed: read.filter((name) => known.has(name)),
        waits: [...waits, ...lost],
    };
}

// invariant: a check nobody could read keeps a computer ready only for an account it already waited for.
function readyBut(
    { ready, unread = [] }: { readonly ready: boolean; readonly unread?: readonly string[] },
    { waits = [] }: Before,
): boolean {
    return (
        ready ||
        (unread.length > 0 && unread.every((name) => waits.some((one) => one.name === name)))
    );
}

export function checkedSetup(result: Ran, id: string, before: Before = {}): Setup {
    if (result.kind === 'refused') {
        return failedSetup('checks.run', result);
    }
    if (result.checks?.machine === id && readyBut(result.checks, before)) {
        return {
            label: 'Ready',
            ready: true,
            installed: [...new Set([...(before.installed ?? []), ...result.checks.installed])],
            ...accountsOf(result.checks, before),
        };
    }
    const label =
        result.checks?.machine === id && !result.said.endsWith('Every check passes')
            ? result.said
            : 'The checks could not be verified.';
    return { label, check: true };
}

// invariant: a sign-in its owner opened is awaited until a check says it is done.
function awaitedOf(
    { awaited }: Setup,
    { waits = [] }: Pick<Setup, 'waits'>,
): Pick<Setup, 'awaited'> {
    return awaited === undefined
        ? {}
        : { awaited: awaited.filter((name) => waits.some((one) => one.name === name)) };
}

// invariant: a program a look finds missing is no longer said to be installed.
// invariant: a computer shown ready stays so when it is looked at again. What else that look finds is told beside it, and
// invariant: an account it no longer names is not known. Nothing changes on a look that ended on no check of it.
export function lookedAgain(result: Ran, id: string, before: Setup): Setup | undefined {
    if (result.kind === 'refused' || result.checks?.machine !== id) {
        return undefined;
    }
    const next = checkedSetup(result, id, before);
    if (next.ready === true) {
        return { ...next, ...awaitedOf(before, next) };
    }
    const { signed = [], waits = [], wrong = [] } = result.checks;
    const told = new Set([...signed, ...waits.map(({ name }) => name)]);
    const unread = (before.waits ?? []).map(({ name }) => name).filter((name) => !told.has(name));
    const accounts = accountsOf({ ...result.checks, unread }, before);
    const found = (before.installed ?? []).filter((name) => !wrong.includes(name));
    return {
        ...before,
        ...accounts,
        ...awaitedOf(before, accounts),
        installed: [...new Set([...found, ...result.checks.installed])],
        other: wrong,
    };
}
