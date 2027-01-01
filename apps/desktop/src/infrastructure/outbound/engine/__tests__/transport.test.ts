import { globSync, readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { describe, expect, test } from 'vitest';

import type { Fleet } from '../../../../application/fleet/gateway.ts';
import type { Attempt, Follow, Pending } from '../../../../application/fleet/read.ts';
import { working } from '../../../../application/gateway/work.ts';
import { DEADLINE, PLAN_DEADLINE, request } from '../deadline.ts';
import { nextEngine } from '../engine.ts';
import { clock, COMPOSED, FLEET, holding, line, lined } from '../fleet/__tests__/bench.ts';
import { engineFleet } from '../fleet/fleet.ts';
import { coveredOf, previewedOf } from '../fleet/foreseen.ts';
import { tauriTransport } from '../tauri.ts';
import { acts, waitsOf } from '../transport.ts';
import type { Link } from '../watched.ts';

const native = readFileSync(new URL('../../../../../native/src/next.rs', import.meta.url), 'utf8');
const sources = fileURLToPath(new URL('../../../../', import.meta.url));
const operation = {
    id: '1',
    label: 'Creating',
    state: 'running',
    call: 'machines.create',
    cancellable: true,
    started: 1,
    steps: [],
    target: { kind: 'machine', name: 'dev' },
};
const plan = { digest: 'abcdeffedcba1234', steps: [{ does: 'Install', key: 'apps' }] };
const calls: Record<string, unknown> = {
    'accounts.list': { signins: [] },
    'activity.cause': { cause: 'programs', programs: [{ name: 'Xcode', processes: 3, share: 62 }] },
    'activity.show': { samples: [{ busy: 53 }] },
    'automations.list': { automations: [], folded: [] },
    'awake.show': { battery: false, 'on-battery': false, percent: 0 },
    'checks.list': { at: '2026-12-13T10:00:00Z', machines: [] },
    'checks.run': {},
    'devices.list': { devices: [], linked: [{ name: 'mini' }] },
    'devices.reach': { answers: true },
    'devices.show': { this: true, fingerprint: 'example', channels: [] },
    'engine.judge': { compatible: true },
    'engine.status': { pid: 12 },
    'extensions.list': { extensions: [] },
    'extensions.state': { extensions: [{ name: 'storage', state: 'on' }] },
    'facts.watch': { epoch: 'e1', facts: [], gone: [], whole: false },
    'hypervisor.show': { name: 'Tart', trust: 'trusted' },
    'images.list': { images: [] },
    'journal.show': { lines: [] },
    'library.list': { sources: [] },
    'library.show': { names: [] },
    'machinefile.covered': {},
    'machinefile.preview': {},
    'machinefile.explain': { values: [{ key: 'size', value: { cpus: 4 } }] },
    'machinefile.list': { files: [{ file: 'dev.yaml', matches: false, source: 'project' }] },
    'machinefile.plan': plan,
    'machinefile.show': COMPOSED,
    'machines.show': { cpus: 2, memory: 4096 },
    'machines.list': FLEET,
    'navigation.read': { machine: [] },
    'needs.list': { needs: [] },
    'operations.list': { operations: [operation] },
    'operations.watch': operation,
    'permissions.list': { permissions: [] },
    'ports.list': { listening: [] },
    'rules.list': { upkeep: '03:00', rules: [] },
    'servers.list': { servers: [] },
    'settings.levels': { settings: [] },
    'storage.show': { used: 20, free: 50, rebuilt: [] },
    'upkeep.show': { at: '03:00' },
    'vault.list': { secrets: [] },
};
const removal = 'machinefile.apply';
const failure = {
    code: 'machinefile.unseen',
    when: 'Review',
    subject: `${plan.digest}, remove old`,
};
// value: a source that asks several at once is stalled on this one alone.
const one: Record<string, readonly [string, string]> = {
    'library.show': ['name', 'web'],
    'machinefile.explain': ['key', 'size'],
    'machines.show': ['name', 'm1'],
};
function answer(call: string) {
    if (call === removal) {
        return line({ failure });
    }
    return line(call.endsWith('.watch') ? { each: calls[call] } : { answer: calls[call] });
}

function subscription(fleet: Fleet, call: string): Follow<unknown> | undefined {
    const feeds: Record<string, Follow<unknown> | undefined> = {
        'devices.show': fleet.device,
        'extensions.list': fleet.extensions,
        'extensions.state': fleet.standing?.('storage', 'm1'),
        'checks.list': fleet.health,
        'images.list': fleet.images,
        'hypervisor.show': fleet.hypervisor,
        'journal.show': fleet.journal,
        'library.list': fleet.library,
        'library.show': fleet.about?.('web'),
        'needs.list': fleet.needs,
        'rules.list': fleet.rules,
        'operations.list': fleet.operations,
        'operations.watch': fleet.operations,
        'permissions.list': fleet.permissions,
        'settings.levels': fleet.choices,
        'upkeep.show': fleet.upkeep,
        'engine.status': fleet.engine,
        'engine.judge': fleet.engine,
        'activity.cause': fleet.cause?.('m1'),
        'activity.show': fleet.usage('m1', 'cpu', '1h'),
        'accounts.list': fleet.accounts('m1'),
        'automations.list': fleet.automations('m1'),
        'awake.show': fleet.awake('m1'),
        'ports.list': fleet.network('m1'),
        'servers.list': fleet.servers('m1'),
        'storage.show': fleet.storage('m1'),
        'vault.list': fleet.passwords('m1'),
        'machinefile.explain': fleet.defaults?.('web'),
        'machinefile.list': fleet.machinefile('m1'),
        'machinefile.plan': fleet.machinefile('m1'),
        'machinefile.show': fleet.composing?.of('web'),
    };
    return feeds[call];
}

function gesture(fleet: Fleet, call: string, see: (value: unknown) => void) {
    return retried(async (attempt) => {
        const inputs = call === 'checks.run' ? { machine: 'm1' } : { device: 'mini' };
        return call === removal
            ? await fleet.preview?.('m1', undefined, true, attempt)
            : await fleet.run({ name: call, inputs }, { kind: 'yes' }, attempt);
    }, see);
}

function retried(ask: (attempt: Attempt) => Promise<unknown>, see: (value: unknown) => void) {
    let owner: AbortController | undefined;
    async function run(): Promise<void> {
        owner?.abort();
        owner = new AbortController();
        const attempt: Attempt = {
            signal: owner.signal,
            reopen: () => {
                void run();
            },
        };
        try {
            const result = await ask(attempt);
            if (!attempt.signal.aborted) {
                see(result);
            }
        } catch (error) {
            if (!attempt.signal.aborted) {
                see(error);
            }
        }
    }
    void run();
    return () => {
        owner?.abort();
    };
}

function exercise(call: string) {
    const timer = clock();
    const engine = holding();
    const transport = lined((name, input, tell, word) => {
        const [key, value] = one[call] ?? [];
        if (name === call && (key === undefined || input[key] === value)) {
            return engine.transport(name, input, tell, word);
        }
        tell(answer(name));
        return () => undefined;
    });
    const fleet = engineFleet({ timer, transport });
    const waits = waitsOf();
    const guide = nextEngine(transport, timer, 'Spwn');
    let pending: Pending | undefined;
    fleet.waiting?.((read) => {
        pending = read;
    });
    const output: unknown[] = [];
    const see = (value: unknown) => {
        output.push(value);
    };
    const start = () => {
        const devices = fleet.devices(see);
        const follow = subscription(fleet, call);
        let stop = follow?.(see);
        if (call === 'navigation.read') {
            stop = guide.navigate(see, (read) => {
                pending = read;
            });
        } else if ([removal, 'checks.run', 'devices.reach'].includes(call)) {
            stop = gesture(fleet, call, see);
        } else if (['machinefile.covered', 'machinefile.preview'].includes(call)) {
            waits.waiting((read) => {
                pending = read;
            });
            stop = foreseeing({ timer, transport, waits }, call, see);
        }
        return () => {
            stop?.();
            devices();
        };
    };
    return { call, start, timer, engine, output, notice: () => pending };
}

function latest(on: ReturnType<typeof exercise>) {
    const last = on.engine.asked.at(-1);
    if (!last) {
        throw new Error('Missing request');
    }
    return last;
}
function replace(on: ReturnType<typeof exercise>) {
    const press = on.notice()?.retry;
    if (!press) {
        throw new Error('Missing retry');
    }
    press();
    press();
    return press;
}

// value: the two reads of a preview, which the window asks inside a press and never on their own.
function foreseeing(link: Link, call: string, see: (value: unknown) => void) {
    return retried(async (attempt) => {
        const seen = { digest: 'sha256:1', press: '1' };
        return call === 'machinefile.covered'
            ? await coveredOf(link, () => true)('m1', seen, attempt)
            : await previewedOf(link, '@spwn/web', attempt);
    }, see);
}

async function stall(on: ReturnType<typeof exercise>, expire: boolean) {
    const stop = on.start();
    const stale = latest(on);
    on.timer.pass(3999);
    const early = on.notice()?.retry;
    on.timer.pass(1);
    const slow = on.notice();
    if (expire) {
        on.timer.pass(
            (['machinefile.list', 'machinefile.plan'].includes(on.call)
                ? PLAN_DEADLINE
                : DEADLINE) - 4000,
        );
    }
    const expired = on.notice()?.kind;
    const cancelled = stale.hung();
    const press = replace(on);
    const fresh = latest(on);
    await flush();
    const before = on.output.length;
    stale.tell(answer(on.call));
    const ignored = on.output.length === before;
    fresh.tell(answer(on.call));
    await flush();
    const replacement = on.output.length > before && !on.notice()?.retry;
    stop();
    press();
    return {
        early,
        retry: typeof press,
        expired,
        cancelled,
        hung: stale.hung(),
        ignored,
        replacement,
        dated: slow?.last !== undefined,
        same:
            fresh.call === on.call &&
            JSON.stringify([fresh.input, fresh.word]) === JSON.stringify([stale.input, stale.word]),
    };
}

const nothing = () => undefined;

async function flush() {
    await Promise.resolve();
    await Promise.resolve();
    await Promise.resolve();
    await Promise.resolve();
}

describe('transport', () => {
    test('every native read has a stall case and only the reader opens the transport', () => {
        // Given - the native host declares every permitted read and the wordless removal form
        const lists = Array.from(
            native.matchAll(/const (?:ASKED|OPERATIONS_READ): [^=]+?= \[(?<body>.*?)\];/gsu),
        );
        const names = lists.flatMap(([, body]) =>
            Array.from((body ?? '').matchAll(/"(?<name>[^"]+)"/gu), (match) => match[1] ?? ''),
        );
        const callers = globSync('**/*.{ts,tsx}', { cwd: sources }).filter(
            (name) =>
                !name.includes('__') &&
                /\.transport\b|\btransport\s*\(|next_ask/u.test(
                    readFileSync(sources + name, 'utf8'),
                ),
        );
        // Then - adding a read or a direct transport call needs a new proof
        expect(names.toSorted((a, b) => a.localeCompare(b))).toStrictEqual(
            Object.keys(calls).toSorted((a, b) => a.localeCompare(b)),
        );
        expect(native).toContain('"machinefile.apply" if input.get("remove").is_some()');
        expect(callers.toSorted((a, b) => a.localeCompare(b))).toStrictEqual([
            'composition/compose.ts',
            'composition/launch.ts',
            'infrastructure/outbound/engine/deadline.ts',
            'infrastructure/outbound/engine/tauri.ts',
        ]);
    });

    test('no module can call the line it holds, or build one, or silence a read', () => {
        // Given - the ways round the reader, each refused by the compiler
        const link: Link = { timer: clock(), transport: holding().transport };
        const { transport: send } = link;
        const ways = [
            () => {
                // @ts-expect-error -- a line is handed on, never called
                link.transport('journal.show', {}, nothing);
            },
            () => {
                // @ts-expect-error -- nor under another name
                send('journal.show', {}, nothing);
            },
            () => {
                const built = tauriTransport(working(nothing));
                // @ts-expect-error -- nor when a module builds its own
                built('journal.show', {}, nothing);
            },
            () => {
                const asked = { call: 'journal.show', input: {} } as const;
                // @ts-expect-error -- and only the watch of operations may stay silent
                request(link, asked, nothing, { quiet: true });
            },
            () => {
                if (typeof send === 'function') {
                    // @ts-expect-error -- nor once it is asked whether it is a function
                    send('journal.show', {}, nothing);
                }
            },
        ];

        // Then - each is a compile error, which the lint reads, and what a module holds is no function
        expect(ways).toHaveLength(5);
        expect(tauriTransport(working(nothing))).toBeTypeOf('object');
    });

    test('every native action stays outside the retry policy', () => {
        // Given - the native host also allows unconfirmed actions
        const lists = Array.from(
            native.matchAll(
                /const (?:LIFE|OWN|OPERATIONS|TOLD|FLEET_ACTS|WINDOW_ACTS): [^=]+?=\s*\[(?<body>.*?)\];/gsu,
            ),
        );
        const names = lists.flatMap(([, body]) =>
            Array.from((body ?? '').matchAll(/"(?<name>[^"]+)"/gu), (match) => match[1] ?? ''),
        );
        // Then - only the two operation reads can offer a retry
        expect(lists).toHaveLength(6);
        expect(names.filter((call) => !acts({ call, input: {} }))).toStrictEqual([
            'operations.list',
            'operations.watch',
        ]);
    });

    // value: the watch of the facts is quiet: its own specs hold what it does, and no notice ever speaks of it.
    test.each([...Object.keys(calls).filter((call) => call !== 'facts.watch'), removal])(
        '%s bounds first and subsequent requests and ignores late replies',
        async (call) => {
            // Given - a silent first request, then the same source opened after a good answer
            const on = exercise(call);
            const first = await stall(on, true);
            const later = await stall(on, true);
            const slow = await stall(on, false);
            // Then - only the replacement can answer, including a retry before expiry
            const expected = {
                early: undefined,
                retry: 'function',
                expired: 'unread',
                cancelled: true,
                hung: true,
                ignored: true,
                replacement: true,
                dated: true,
                same: true,
            };
            expect(first).toStrictEqual({ ...expected, dated: false });
            expect(later).toStrictEqual(expected);
            expect(slow).toStrictEqual({ ...expected, cancelled: false, expired: 'waiting' });
            // Then - whoever shows it, it is asked once each time it opens
            expect(on.engine.asked).toHaveLength(6);
        },
    );
});
