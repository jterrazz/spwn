import { PROJECT_FILE } from './catalogued.ts';

type Guest = {
    readonly cpus: number;
    readonly disk: number;
    readonly ephemeral?: true;
    readonly file: string;
    readonly id: string;
    readonly memory: number;
    readonly state: 'running' | 'stopped';
    readonly system: 'linux' | 'macos';
};

const guest = (
    id: string,
    [system, state, memory]: readonly [Guest['system'], Guest['state'], number],
    file = '',
): Guest => ({ cpus: memory > 8 ? 8 : 4, disk: memory * 3, file, id, memory, state, system });

const DEV = guest('dev', ['linux', 'running', 8], '@spwn/developer');
const IOS = guest('ios-build', ['macos', 'running', 16], PROJECT_FILE);
const BOOKS = guest('books', ['linux', 'stopped', 4], '@spwn/bookkeeper');
const SEVERAL = [DEV, IOS, BOOKS];
const SIX = [
    DEV,
    IOS,
    BOOKS,
    guest('support', ['linux', 'running', 4], '@spwn/customer-support'),
    guest('charts', ['linux', 'running', 12], '@spwn/data-analyst'),
    { ...guest('try-out', ['linux', 'running', 4]), ephemeral: true as const },
];

// value: the machines a Mac can be asked to hold, by the word that asks for them.
const HELD: Readonly<Record<string, readonly Guest[]>> = {
    eleven: [
        ...SIX.map((one) => ({ ...one, id: `${one.id}-for-the-northern-region-office` })),
        ...['invoices-and-receipts-archive', 'customer-interviews-transcription'].map((id) =>
            guest(id, ['linux', 'running', 4], '@spwn/bookkeeper'),
        ),
        guest('spring-campaign-video-rendering', ['linux', 'running', 8], '@spwn/video-editor'),
        guest('nightly-integration-tests-macos', ['macos', 'stopped', 16], PROJECT_FILE),
        guest('quarterly-forecast-notebooks', ['linux', 'stopped', 16], '@spwn/data-analyst'),
    ],
    none: [],
    one: [DEV],
    over: [
        guest('dev', ['linux', 'running', 32], '@spwn/developer'),
        guest('charts', ['linux', 'running', 32], '@spwn/data-analyst'),
        guest('ios-build', ['macos', 'running', 16], PROJECT_FILE),
    ],
    six: SIX,
};

// value: how the linked Mac answers: at once, no longer after a first answer, never, or not even with a refusal.
const LINKED = ['away', 'gone', 'none', 'on', 'silent'] as const;
type Linked = (typeof LINKED)[number];

export type Macs = {
    readonly held?: string | undefined;
    readonly linked?: string | undefined;
};

// value: what a machine was given to work with, as its own activity measures it.
export function roomOf(held: string | undefined, id: unknown) {
    const one = (HELD[held ?? ''] ?? SEVERAL).find((machine) => machine.id === id);
    return one === undefined
        ? undefined
        : { cores: one.cpus, disk: one.disk * 1024 ** 3, memoryBytes: one.memory * 1024 ** 3 };
}

const MAC = 'This Mac';
const STUDIO = 'Studio';

function checkedOf(guests: readonly Guest[], at: number) {
    return {
        at: new Date(at).toISOString(),
        machines: [{ file: '', id: MAC }, ...guests].map(({ file, id }) => ({
            device: MAC,
            machine: id,
            machinefile: file,
            observed: {},
            rows: [],
            verdict: { differ: 0, says: 'No observations', unread: 0 },
        })),
    };
}

// invariant: an engine of before leaves a machine's system out, as a real one does.
function listOf(guests: readonly Guest[], legacy: boolean) {
    return {
        machines: [
            { id: MAC, kind: 'this-mac', name: MAC, state: 'running', title: 'Mac Mini' },
            ...guests.map(({ disk, ephemeral, id, state, system }) => ({
                disk,
                ...(ephemeral === true ? { ephemeral } : {}),
                id,
                name: id,
                state,
                ...(legacy ? {} : { system }),
            })),
        ],
    };
}

// value: the answers of an engine about its Mac, the machines on it and the Mac it is linked with.
export function macsOf(
    now: () => number,
    { held, legacy, linked = 'on' }: Macs & { readonly legacy: boolean },
): (call: string, input: Readonly<Record<string, unknown>>) => object | undefined {
    const guests = HELD[held ?? ''] ?? SEVERAL;
    const link: Linked = LINKED.find((one) => one === linked) ?? 'on';
    let answered = false;
    const reached = (): object | undefined => {
        const answers = link === 'on' || (link === 'gone' && !answered);
        answered = true;
        return link === 'silent'
            ? undefined
            : {
                  answers,
                  at: new Date(now()).toISOString(),
                  name: STUDIO,
                  ...(answers
                      ? { build: '0.11.0' }
                      : { says: 'Open Spwn on the other Mac and check SSH access.' }),
              };
    };
    return (call, input) => {
        switch (call) {
            case 'checks.list': {
                return checkedOf(guests, now());
            }
            case 'devices.list': {
                return { devices: [], linked: link === 'none' ? [] : [{ name: STUDIO }] };
            }
            case 'devices.reach': {
                return reached();
            }
            case 'machines.show': {
                const one = guests.find(({ id }) => id === input.name);
                return one === undefined
                    ? undefined
                    : { cpus: one.cpus, id: one.id, memory: one.memory * 1024, state: one.state };
            }
            case 'machines.watch': {
                return listOf(guests, legacy);
            }
            default: {
                return;
            }
        }
    };
}
