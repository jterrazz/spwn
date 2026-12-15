import type { Ran } from '../../../../../../application/fleet/gateway.ts';
import type { Guiding, Walked } from '../guiding.ts';

// value: the Guide as the mock opens it: Apple silicon with 212 GB free, a trusted Tart, named Macbook, Local Network
// value: not asked, the login item on and Notifications never asked.
export const FIRST: Walked = {
    hypervisor: { name: 'Tart', trust: 'trusted' },
    login: { on: true, said: ['ok', 'Granted'], switched: true },
    mac: { chip: 'apple', said: ['ok', 'Apple silicon · 212 GB free'] },
    name: 'Macbook',
    network: { found: 'untried', said: ['off', 'Not asked'] },
    notifications: { asked: true, said: ['off', 'Not asked'] },
};

// value: the step that sets this account up for machines, not made, whose remedy asks the owner's yes.
export const UNOWNED: NonNullable<Walked['machines']> = {
    asks: {
        detail: 'Spwn runs machines of its own, on its own tart, in this account.',
        kind: 'yes',
        loses: 'Nothing: the file it makes stays until you remove it.',
        title: 'Run machines in this account?',
        verb: 'Set up',
    },
    made: false,
    said: ['warn', 'Not set up'],
};

export const ALLOWED: Walked['network'] = { found: 'allowed', said: ['ok', 'Allowed'] };
export const REFUSED: Walked['network'] = { found: 'refused', said: ['bad', 'Not allowed'] };
export const NOT_YET: Walked['network'] = { found: 'not-yet', said: ['warn', 'Not allowed yet'] };

export type Staged = {
    readonly calls: string[];
    readonly guiding: Guiding;
};

// value: a Guide that stands in for the composition's: it remembers each act asked of it, answers what `answers` says
// value: of that act, done otherwise, and then reads what `after` says the act changed.
export function staged(
    first: Walked,
    asked: {
        readonly after?: Readonly<Record<string, Partial<Walked>>>;
        readonly answers?: Readonly<Record<string, Ran>>;
        readonly app?: string;
    } = {},
): Staged {
    const calls: string[] = [];
    let walked = first;
    const told: { hear: (walked: Walked) => void } = { hear: () => undefined };
    const made = async (act: string): Promise<Ran> => {
        calls.push(act);
        const changed = asked.after?.[act];
        if (changed !== undefined) {
            walked = { ...walked, ...changed };
            told.hear(walked);
        }
        return await Promise.resolve(asked.answers?.[act] ?? { kind: 'done', said: 'Done.' });
    };
    return {
        calls,
        guiding: {
            app: asked.app ?? 'Spwn',
            finish: () => {
                calls.push('finish');
            },
            follow: (heard) => {
                told.hear = heard;
                heard(walked);
                return () => undefined;
            },
            login: async (on) => await made(on ? 'login on' : 'login off'),
            name: async (typed) => await made(`name ${typed}`),
            notify: async () => await made('notify'),
            own: async (answer) => await made(answer === undefined ? 'own' : `own ${answer.kind}`),
            pane: async () => await made('pane'),
            reach: async () => await made('reach'),
        },
    };
}
