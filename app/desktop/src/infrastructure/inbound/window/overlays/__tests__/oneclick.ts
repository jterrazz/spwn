import { clock, holding, line } from '../../../../outbound/engine/fleet/__tests__/bench.ts';
import { textOf } from '../../../../outbound/engine/fleet/asked.ts';
import { engineFleet } from '../../../../outbound/engine/fleet/fleet.ts';
import refusals from '../../../../outbound/engine/fleet/refusals.generated.json' with { type: 'json' };
import { actsOf } from '../../../../outbound/engine/watched.ts';
import type { Transport } from '../../../../outbound/engine/watched.ts';
import { foresees, stepsOf } from './foreseen.ts';
import { later } from './later.ts';

const file = '@spwn/developer';
export const digest = '0123456789abcdef';
const step = {
    key: 'plugins',
    does: 'install ruff (1.0) with uv for @spwn/ruff',
    run: 'uv tool install ruff==1.0',
};
const script =
    'run the install script of @spwn/ruff, fetched from https://ruff.example as the install runs, of the plugin sha256:1';
const status = { open: true, pid: 70, since: '2026-12-01T10:00:00Z' };
const claim = {
    id: 'creating',
    call: 'machines.create',
    target: { kind: 'machine', name: 'lab-2' },
    started: 1,
    cancellable: true,
    steps: [],
    state: 'running',
    label: 'Creating Lab',
};

function planOf(id: string, fault: string) {
    return {
        file,
        machine: id,
        digest,
        steps: [step],
        ...(fault === 'other plan' ? { machine: 'other' } : {}),
        ...(fault === 'source' ? { file: '@other/developer' } : {}),
        ...(fault === 'admin' ? { machine: 'This Mac', steps: [{ ...step, root: true }] } : {}),
        ...(fault === 'root' ? { steps: [{ ...step, root: true }] } : {}),
        ...(fault === 'extra'
            ? { steps: [step, { key: 'network', does: 'open port 8080', run: 'ufw allow 8080' }] }
            : {}),
        ...(fault === 'command' ? { steps: [{ ...step, run: 'uv tool install other' }] } : {}),
        ...(fault === 'unnamed'
            ? { steps: [{ ...step, does: 'install ruff (1.0) with uv for @spwn/other' }] }
            : {}),
        ...(fault === 'removal' ? { steps: [{ ...step, removes: true }] } : {}),
        ...(fault === 'empty' ? { steps: [] } : {}),
        ...(fault === 'script' ? { steps: [{ ...step, does: script, run: 'sh ruff' }] } : {}),
        ...(fault === 'packs'
            ? { steps: [step, { key: 'packs', does: 'install agent-base', run: 'sh agent-base' }] }
            : {}),
    };
}

function explanation(key: string, fault: string, changed: boolean) {
    if (key === 'plugins' && fault === 'unread') {
        return {};
    }
    const keys: Record<string, unknown> = {
        size: { cpus: 2, memory: '4G', disk: '64G' },
        image: '@spwn/ubuntu',
        plugins: changed ? ['@spwn/other'] : ['@spwn/ruff'],
        packs: /^packs|foreseen/u.test(fault) ? ['@spwn/agent-base'] : [],
    };
    return { machine: 'This Mac', file, values: [{ key, from: file, value: keys[key] }] };
}

// value: the computers whose owner signed in to Claude in their terminal.
export const signedIn = new Set<string>();

// value: the computers whose engine cannot read that account.
export const unread = new Set<string>();

// value: how the engine says a job, its sample and its skills, and an older one that serves only what it names.
function shown(fault: string) {
    const names = ['@spwn/ruff'];
    return ['held', 'sign-in', 'sign-in here'].includes(fault)
        ? {
              names,
              start: { waits: ['claude'], sample: 'Fixes a small program.' },
              skills: [{ name: 'review', summary: 'Review a change before it ships.' }],
          }
        : { names };
}

const claude = {
    kind: 'check',
    item: 'claude-auth',
    state: 'needs a look',
    have: 'signed-out',
    want: 'signed-in',
    fix: 'In the machine run `claude auth login`.',
};

// value: the checks of a computer whose account is signed out, signed in, or cannot be read. `here` is an engine that
// value: opens the sign-in itself.
function accounted(fault: string, machine: string) {
    const { have, fix, ...bare } = claude;
    const signin = fault === 'sign-in here' ? { signin: 'claude' } : {};
    const [says, differ, lost, row] = unread.has(machine)
        ? ['1 not read', 0, 1, { ...bare, state: 'unknown', why: 'it did not say it' }]
        : signedIn.has(machine)
          ? ['In order', 0, 0, { ...bare, have: 'signed-in', state: 'as expected' }]
          : ['1 differs', 1, 0, { ...bare, have, fix, ...signin }];
    const rows = [{ kind: 'item', item: 'ruff', state: 'present' }, row];
    return { machine, rows, verdict: { says, differ, unread: lost } };
}

function checks(fault: string, machine: string) {
    if (fault === 'unverified') {
        return { machine, rows: [], verdict: { says: '1 not read', differ: 0, unread: 1 } };
    }
    if (fault.startsWith('sign-in')) {
        return accounted(fault, machine);
    }
    const item =
        fault === 'only checks'
            ? { kind: 'check', item: 'disk', state: 'as expected' }
            : { kind: 'item', item: 'ruff', state: 'present' };
    return { machine, rows: [item], verdict: { says: 'In order', differ: 0, unread: 0 } };
}

function installed(plan: { readonly steps: readonly (typeof step)[] }, fault: string) {
    return {
        ...plan,
        digest: fault === 'digest' ? 'aaaaaaaaaaaaaaaa' : digest,
        steps:
            fault === 'incomplete'
                ? []
                : plan.steps.map(({ key, does }) => ({ key, does, output: '' })),
    };
}

const item = { name: file, summary: 'Build software.', icon: 'code', proof: 'preview' };
const kinds = [{ kind: 'machinefile', files: [item] }];

function replyTo(fault: string) {
    const guest = { name: 'Lab', id: 'lab-2', state: 'stopped' };
    const op = { ...claim, state: 'done', ended: 3 };
    const plan = { ...planOf(guest.id, fault), ...stepsOf(fault) };
    let created = false;
    let applied = false;
    let reads = 0;
    const info: Record<string, () => unknown> = {
        'library.list': () => ({ sources: [{ source: 'spwn', kinds }] }),
        'library.show': () => shown(fault),
        'devices.list': () => ({ devices: [] }),
        'engine.status': () => (fault === 'relaunch' && created ? { ...status, pid: 88 } : status),
        'images.list': () => ({ images: [{ name: 'ubuntu', system: 'linux', state: 'absent' }] }),
        'operations.list': () => ({
            operations: created ? [{ ...op, id: fault === 'replaced' ? 'again' : op.id }] : [],
        }),
        'machines.show': () => guest,
        'machinefile.list': () => ({
            machine: guest.id,
            files: [{ file, source: '@spwn', matches: fault === 'settled' }],
        }),
        'machinefile.plan': () => plan,
        'checks.run': () => checks(fault, guest.id),
        ...foresees(fault, () => plan, guest.id),
    };
    const reply = (call: string, key: string): unknown => {
        switch (call) {
            case 'machinefile.explain': {
                reads += key === 'plugins' ? 1 : 0;
                return explanation(
                    key,
                    fault,
                    (created && fault === 'content') ||
                        (applied && fault === 'late change') ||
                        (reads > 1 && fault === 'edited'),
                );
            }
            case 'machines.create': {
                created = true;
                if (fault === 'host') {
                    return { ...guest, id: 'This Mac', kind: 'this-mac' };
                }
                return fault === 'other guest' ? { ...guest, id: 'other' } : guest;
            }
            case 'machines.start': {
                guest.state = 'running';
                return guest;
            }
            case 'machinefile.apply': {
                applied = true;
                return installed(plan, fault);
            }
            default: {
                return info[call]?.() ?? {};
            }
        }
    };
    return { reply, guest, op };
}

type Tell = (data: unknown) => void;

// value: two computers of one press: both made and the first start held, or the second creation refused.
function pairOf(fault: string) {
    const names: string[] = [];
    const made = () =>
        names.map((name, index) => ({
            ...claim,
            id: `creating-${String(index)}`,
            target: { kind: 'machine', name: name.toLowerCase() },
        }));
    const machines = () =>
        names.map((name) => ({ name, id: name.toLowerCase(), state: 'stopped' }));
    const reads: Record<string, (input: object) => unknown> = {
        'operations.list': () => ({
            operations: made().map((one) => ({ ...one, state: 'done', ended: 3 })),
        }),
        'machines.show': (input) =>
            machines().find((one) => one.id === textOf(input, 'name')) ?? {},
        'machinefile.list': (input) => ({
            machine: textOf(input, 'machine'),
            files: [{ file, source: '@spwn', matches: false }],
        }),
    };
    const answer = (call: string, input: object, tell: Tell): boolean => {
        if (call === 'machines.create') {
            names.push(textOf(input, 'name') ?? '');
            tell({ operation: made().at(-1) });
            if (fault === 'batch refused' && names.length === 2) {
                names.pop();
                tell({ failure: { code: 'machine.no-image', when: 'Image unavailable' } });
            } else {
                tell({ answer: machines().at(-1) });
            }
            return true;
        }
        const read = reads[call];
        if (read) {
            tell({ answer: read(input) });
        }
        return read !== undefined || call === 'machines.start';
    };
    return { answer, machines };
}

// value: the computers whose list of software came.
export const listed = new Set<string>();

// value: what an engine refuses: a plan whose list has not come, or an installation that stops.
function refusalOf(fault: string, call: string, id: string): string | undefined {
    if (fault.endsWith('coming') && call === 'machinefile.plan' && !listed.has(id)) {
        return refusals.listDownloading;
    }
    return fault.endsWith('stopped') && call === 'machinefile.apply'
        ? refusals.interrupted
        : undefined;
}

// invariant: wired as the window is composed. Every answered act has the lists read again, and nothing answers at once.
export function workstation(fault = '', seed = 1) {
    const engine = holding();
    const time = clock();
    const { reply, guest, op } = replyTo(fault);
    const pair = fault.startsWith('batch') ? pairOf(fault) : undefined;
    let known: readonly object[] = ['existing', 'expired', 'settled'].includes(fault)
        ? [{ ...guest, name: 'Previous' }]
        : [];
    const machines = () => pair?.machines() ?? known;
    let refused = 0;
    const silent = () => fault === 'silent' && engine.of('machines.start').length > 0;
    const act = (call: string, tell: Tell): void => {
        if (call === 'machines.create' && fault === 'foreseen stale' && refused === 0) {
            refused += 1;
            tell({ failure: { code: 'machine.preview-unread', when: 'Not shown here' } });
            return;
        }
        if (call === 'machines.create') {
            tell({ operation: claim });
        }
        if (call === 'machines.start' && fault === 'held') {
            return;
        }
        const answer = reply(call, '');
        known = [{ ...guest }];
        if (!silent()) {
            for (const one of engine.of('machines.watch')) {
                one.tell(line({ each: { machines: machines() } }));
            }
        }
        for (const one of engine.of('operations.watch')) {
            one.tell(line({ each: op }));
        }
        if (call !== 'machines.create' || fault !== 'unanswered') {
            tell({ answer });
        }
    };
    const transport: Transport = (call, input, heard, word) => {
        const stop = engine.transport(call, input, heard, word);
        const tell: Tell = (data) => {
            heard(line(data));
        };
        const refusal = refusalOf(fault, call, guest.id);
        if (call === 'machines.watch') {
            if (!silent()) {
                tell({ each: { machines: machines() } });
            }
        } else if (call !== 'operations.watch' && pair?.answer(call, input, tell) !== true) {
            if (call === 'machines.create' || call === 'machines.start') {
                act(call, tell);
            } else if (refusal !== undefined) {
                tell({ failure: { code: refusal, when: 'not yet' } });
            } else {
                tell({ answer: reply(call, String(input.key)) });
            }
        }
        return stop;
    };
    const fleet = engineFleet({ acts: actsOf(), timer: time, transport: later(transport, seed) });
    return { fleet, engine, time };
}
