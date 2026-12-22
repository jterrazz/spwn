import { clock, holding, line } from '../../../../outbound/engine/fleet/__tests__/bench.ts';
import { textOf } from '../../../../outbound/engine/fleet/asked.ts';
import { engineFleet } from '../../../../outbound/engine/fleet/fleet.ts';

const file = '@spwn/developer';
export const digest = '0123456789abcdef';
const step = {
    key: 'plugins',
    does: 'install ruff (1.0) with uv for @spwn/ruff',
    run: 'uv tool install ruff==1.0',
};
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
        ...(fault === 'extra' ? { steps: [step, { ...step, key: 'network' }] } : {}),
        ...(fault === 'command' ? { steps: [{ ...step, run: 'uv tool install other' }] } : {}),
        ...(fault === 'unnamed'
            ? { steps: [{ ...step, does: 'install ruff (1.0) with uv for @spwn/other' }] }
            : {}),
        ...(fault === 'removal' ? { steps: [{ ...step, removes: true }] } : {}),
        ...(fault === 'empty' ? { steps: [] } : {}),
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
        packs: fault.startsWith('packs') ? ['@spwn/agent-base'] : [],
    };
    return { machine: 'This Mac', file, values: [{ key, from: file, value: keys[key] }] };
}

function checks(fault: string, machine: string) {
    if (fault === 'unverified') {
        return { machine, rows: [], verdict: { says: '1 not read', differ: 0, unread: 1 } };
    }
    const item =
        fault === 'only checks'
            ? { kind: 'check', item: 'disk', state: 'as expected' }
            : { kind: 'item', item: 'ruff', state: 'present' };
    return { machine, rows: [item], verdict: { says: 'In order', differ: 0, unread: 0 } };
}

function installed(plan: ReturnType<typeof planOf>, fault: string) {
    return {
        ...plan,
        digest: fault === 'digest' ? 'aaaaaaaaaaaaaaaa' : digest,
        steps: fault === 'incomplete' ? [] : [{ key: step.key, does: step.does, output: '' }],
    };
}

function replyTo(fault: string) {
    const item = { name: file, summary: 'Build software.', icon: 'code', proof: 'preview' };
    const kinds = [{ kind: 'machinefile', files: [item] }];
    const guest = { name: 'Lab', id: 'lab-2', state: 'stopped' };
    const op = { ...claim, state: 'done', ended: 3 };
    const plan = planOf(guest.id, fault);
    let created = false;
    let applied = false;
    let reads = 0;
    const info: Record<string, () => unknown> = {
        'library.list': () => ({ sources: [{ source: 'spwn', kinds }] }),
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

type Engine = ReturnType<typeof holding>;
type Said = { readonly tell: Parameters<Engine['transport']>[2]; readonly fault: string };

// value: two computers of one press: both made and the first start held, or the second creation refused.
function pair(engine: Engine, call: string, input: object, { tell, fault }: Said): boolean {
    if (!fault.startsWith('batch')) {
        return false;
    }
    const names = engine.of('machines.create').map((one) => textOf(one.input, 'name') ?? '');
    const made = names.map((name, index) => ({
        ...claim,
        id: `creating-${String(index)}`,
        target: { kind: 'machine', name: name.toLowerCase() },
    }));
    const guests = names.map((name) => ({ name, id: name.toLowerCase(), state: 'stopped' }));
    if (call === 'operations.list') {
        tell(
            line({
                answer: { operations: made.map((one) => ({ ...one, state: 'done', ended: 3 })) },
            }),
        );
        return true;
    }
    if (call === 'machines.show') {
        const id = textOf(input, 'name');
        tell(line({ answer: guests.find((one) => one.id === id) ?? {} }));
        return true;
    }
    if (call === 'machinefile.list') {
        const files = [{ file, source: '@spwn', matches: false }];
        tell(line({ answer: { machine: textOf(input, 'machine'), files } }));
        return true;
    }
    if (call !== 'machines.create') {
        return call === 'machines.start';
    }
    tell(line({ operation: made.at(-1) }));
    if (fault === 'batch refused' && names.length === 2) {
        tell(line({ failure: { code: 'machine.no-image', when: 'Image unavailable' } }));
        return true;
    }
    engine.of('machines.watch')[0]?.tell(line({ each: { machines: guests } }));
    tell(line({ answer: guests.at(-1) }));
    return true;
}

export function workstation(fault = '') {
    const engine = holding();
    const { reply, guest, op } = replyTo(fault);
    const fleet = engineFleet({
        timer: clock(),
        transport: (call, input, tell, word) => {
            const stop = engine.transport(call, input, tell, word);
            if (pair(engine, call, input, { tell, fault })) {
                return stop;
            }
            if (call === 'machines.watch') {
                tell(
                    line({
                        each: {
                            machines: ['existing', 'expired', 'settled'].includes(fault)
                                ? [{ ...guest, name: 'Previous' }]
                                : [],
                        },
                    }),
                );
            } else if (call !== 'operations.watch') {
                if (call === 'machines.create') {
                    tell(line({ operation: claim }));
                }
                if (call === 'machines.start' && fault === 'held') {
                    return stop;
                }
                const answer = reply(call, String(input.key));
                if (call === 'machines.create' || call === 'machines.start') {
                    engine.of('machines.watch')[0]?.tell(line({ each: { machines: [guest] } }));
                    engine.of('operations.watch')[0]?.tell(line({ each: op }));
                }
                tell(line({ answer }));
            }
            return stop;
        },
    });
    return { fleet, engine };
}
