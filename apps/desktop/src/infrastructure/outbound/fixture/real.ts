import type { Fleet } from '../../../application/fleet/gateway.ts';
import type { Picture } from '../../../application/gateway/shell.ts';
import { sealed } from '../engine/deadline.ts';
import { engineFleet } from '../engine/fleet/fleet.ts';
import refusals from '../engine/fleet/refusals.generated.json' with { type: 'json' };
import { actsOf } from '../engine/watched.ts';
import type { Timer, Transport } from '../engine/watched.ts';
import { catalogue, IMAGES } from './catalogued.ts';
import { CAUSED } from './caused.ts';
import { kinOf } from './family.ts';
import { RULES } from './history.ts';
import { JOBS } from './jobs.ts';
import { macsOf, roomOf } from './macs.ts';
import type { Macs } from './macs.ts';
import { IDLE, plannedOf } from './plans.ts';
import { FIXED_NOW } from './state.ts';

const EXTENSIONS = [
    ['accounts', 'Accounts', 'key', 'Sign a machine in to the services its tools need.'],
    ['activity', 'Activity', 'pulse', 'See how hard a machine works, now and over the last hours.'],
    ['awake', 'Awake', 'sun', 'Keep an idle Mac from sleeping for a set time.'],
    ['automations', 'Automations', 'layers', 'See what a machine runs with no window.'],
    ['ports', 'Ports', 'arrows', 'See what listens on a machine and who can reach it.'],
    [
        'servers',
        'Servers',
        'server',
        'Keep a machine running as a server, and check that it answers.',
    ],
    ['storage', 'Storage', 'database', 'See what a machine keeps and free what it can rebuild.'],
];

const HARDWARE = {
    chip: 'Apple M4 Pro',
    cores: 14,
    memoryBytes: 64 * 1024 ** 3,
    uptimeSeconds: 9000,
};

const MAC = { ...HARDWARE, disk: 893 * 1024 ** 3 };

// value: a machine works within what it was given, never within the Mac's own.
function activity(at: number, span: unknown, uncounted: boolean, room: ReturnType<typeof roomOf>) {
    const { cores, disk: total, memoryBytes } = room ?? MAC;
    const capacity = uncounted ? {} : { cores };
    const disk = { total, used: Math.round(total * 0.561) };
    const share = memoryBytes / HARDWARE.memoryBytes;
    const pace = room === undefined ? 1 : 0.3;
    const samples = Array.from(
        { length: span === '6m' ? 6 : span === '24h' ? 1440 : 60 },
        (_, i) => ({
            at: new Date(at - i * 60_000).toISOString(),
            ...capacity,
            busy: Math.round(
                pace * (i === 2 ? 243 : 75 + 38 * Math.cos(i / 4) + 23 * Math.sin(i * 3)),
            ),
            disk,
            memory: {
                total: memoryBytes,
                used: Math.round((46 + 3 * Math.sin(i / 3) + 2 * Math.cos(i)) * share * 1024 ** 3),
            },
        }),
    ).toReversed();
    return {
        machine: 'This Mac',
        span,
        samples,
        ...capacity,
        now: samples.at(-1)?.busy,
        memory: samples.at(-1)?.memory,
        disk,
        rates: [],
    };
}

function calls(at: number) {
    return [
        'machines.create',
        'machines.create',
        'engine.quit',
        'machines.delete',
        'machines.stop',
        'machines.create',
        'machines.delete',
        'machines.create',
        'engine.quit',
    ].map((call, i) => ({
        call,
        at: new Date(at - (i < 3 ? 1 : i < 8 ? 2 : 4) * 86_400_000 - i * 360_000).toISOString(),
        actor: 'you',
        ...(i === 0
            ? {
                  target: 'Dev',
                  sentence:
                      'the Machinefile a machine is made from cannot be read, or holds what a machine could not follow, so nothing is made',
              }
            : {}),
        took: i === 2 ? 0 : 2600,
        ...(i < 2 ? { outcome: 'refused', failure: refusals.badMachinefile } : { outcome: 'done' }),
    }));
}

function extensions(machine: string) {
    return {
        'engine.status': { pid: 7 },
        'engine.judge': { compatible: true },
        'accounts.list': {
            machine,
            signins: [
                { provider: 'gh', label: 'GitHub', state: 'signed-in', who: 'alex' },
                { provider: 'npm', label: 'npm', state: 'signed-out', who: '' },
            ],
        },
        'awake.show': { battery: false, 'on-battery': false, percent: 0 },
        'automations.list': {
            machine,
            automations: JOBS,
            folded: [],
        },
        'servers.list': { servers: [] },
        'storage.show': {
            used: 501 * 1024,
            free: 392 * 1024,
            rebuilt: [
                { goes: 'derived data', plugin: 'xcode', size: 3100 },
                { goes: 'npm cache', plugin: 'npm', size: 1400 },
                { goes: 'the whole .cache', plugin: 'every program', size: 2300 },
            ],
            unread: [],
        },
        'ports.list': {
            shares: [{ link: 'https://mac-mini.example.ts.net', port: 3000, to: 'private' }],
            listening: [
                ...Array.from({ length: 30 }, (_, i) => ({ port: 4336 + i, reach: 'local' })),
                ...[5000, 7000].map((port) => ({
                    port,
                    program: 'AirPlay (ControlCenter)',
                    reach: 'needs-you',
                })),
                { port: 50_936, reach: 'needs-you' },
            ],
        },
        'permissions.list': {
            permissions: ['Local Network', 'Open at login', 'Notifications', 'Touch ID'].map(
                (name) => ({
                    name,
                    required: false,
                    state: 'unread',
                    reason: 'Access on this device.',
                }),
            ),
        },
        'hypervisor.show': { name: 'Tart', trust: 'trusted' },
    };
}

// value: the rules of this Mac, all off, or those a machine on it inherits.
const ruled = (more: { readonly inherited?: true } = {}) => ({
    upkeep: '03:00',
    rules: RULES.map((rule, i) => ({
        id: String(i),
        sentence: rule.s,
        kind: rule.k === 'Reports' ? 'reports' : rule.k === 'Blocks' ? 'blocks' : 'acts',
        on: false,
        ...more,
    })),
});

function answers(at: number, uncounted: boolean): Readonly<Record<string, unknown>> {
    const machine = 'This Mac';
    return {
        'devices.show': {
            this: true,
            name: machine,
            channels: ['machines'],
            fingerprint: 'example',
            paired: '',
            ...(uncounted ? {} : HARDWARE),
        },
        ...IDLE,
        'extensions.list': {
            extensions: EXTENSIONS.map(([name, title, icon, summary]) => ({
                name,
                summary,
                pages: [{ title, icon }],
            })),
        },
        'journal.show': { lines: calls(at) },
        'library.list': catalogue(),
        'images.list': {
            images: IMAGES.map((name) => ({
                name,
                system: name.startsWith('mac') ? 'macos' : 'linux',
                state: name.startsWith('mac') ? 'absent' : 'here',
            })),
        },
        'rules.list': ruled(),
        'upkeep.show': { at: '03:00' },
        ...extensions(machine),
    };
}

// invariant: the installed window's readers see only synthetic documents. No transport reaches a process.
export function realFleet(
    timer: Timer,
    {
        uncounted = false,
        macs = {},
        picture,
        wrap,
    }: {
        // value: whether the Mac says no count of its processors, nor what it is made of.
        readonly uncounted?: boolean;
        readonly macs?: Macs;
        // value: the list kept at the last opening, which has the preview's own engine answer the acts too.
        readonly picture?: Picture;
        readonly wrap?: (transport: Transport) => Transport;
    } = {},
): Fleet {
    const now = () => timer.now?.().getTime() ?? FIXED_NOW;
    const docs = { ...answers(now(), uncounted), ...(uncounted ? {} : CAUSED) };
    const asked = macsOf(now, macs);
    const kin = kinOf(macs.held, now(), calls);
    const transport: Transport = (call, input, heard, word) => {
        const answer =
            plannedOf(call, input, word) ??
            asked(call, input) ??
            kin(call, input) ??
            (call === 'rules.list' && input.machine !== undefined
                ? ruled({ inherited: true })
                : undefined) ??
            (call === 'activity.show'
                ? activity(now(), input.span, uncounted, roomOf(macs.held, input.machine))
                : docs[call]);
        if (answer !== undefined) {
            heard({ kind: 'line', line: JSON.stringify({ answer }) });
        } else if (!call.endsWith('.watch') && call !== 'devices.reach') {
            heard({ kind: 'lost', said: 'Unavailable in this preview.' });
        }
        return () => undefined;
    };
    const fleet = engineFleet({
        acts: actsOf(),
        ...(picture === undefined ? {} : { picture }),
        timer,
        transport: sealed(wrap?.(transport) ?? transport),
    });
    if (picture !== undefined) {
        return fleet;
    }
    return {
        ...fleet,
        run: async () => ({ kind: 'refused', said: 'This preview is read-only.' }),
    };
}
