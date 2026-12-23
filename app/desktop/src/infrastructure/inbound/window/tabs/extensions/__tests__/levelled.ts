import type { Fleet } from '../../../../../../application/fleet/gateway.ts';
import type { Levels } from '../../../../../../application/fleet/model.ts';
import type { Follow } from '../../../../../../application/fleet/read.ts';
import { UNSERVED } from '../../../../../../application/fleet/read.ts';
import { fixture, once } from './demo.ts';

const EACH = { devices: {}, machines: {} } as const;

// value: values set at each level, as an engine that serves them would answer: no engine does yet, and the demo says
// value: none.
const LEVELS: Readonly<Record<string, readonly [string, Levels]>> = {
    accounts: [
        'On every machine; development-linux has its own',
        {
            all: 'GitHub and npm, from the vault',
            devices: {},
            machines: { 'development-linux': 'Its own GitHub sign-in' },
        },
    ],
    awake: [
        'On every device; Mac mini and MacBook Pro have their own',
        {
            all: 'While machines run',
            devices: {
                'mac-mini': 'Until 18:00, then while machines run',
                'macbook-pro': 'While it is plugged in',
            },
            machines: {},
        },
    ],
    network: [
        'On every machine; Mac mini (old) and web-server have their own',
        {
            all: 'Tailnet only, no public port',
            devices: { 'mac-mini-old': 'Tailnet only, SSH from the old cluster' },
            machines: { 'web-server': 'Port 8080 shared on the tailnet' },
        },
    ],
    servers: [
        'Only on web-server and studio-infrastructure',
        {
            devices: {},
            machines: {
                'studio-infrastructure': 'Checked every minute',
                'web-server': 'Checked every minute',
            },
        },
    ],
    storage: ['On every machine', { all: 'Read every 5 min', ...EACH }],
    usage: ['On every machine', { all: 'Every 2 s while watched, 60 s otherwise', ...EACH }],
};

const answered =
    <T>(value: T): Follow<T> =>
    (told) => {
        told({ at: 0, kept: false, kind: 'read', value });
        return () => undefined;
    };

// value: the demo over an engine that serves the levels of its extensions and takes a change of one, each extension under
// value: the name the engine gives it when one is given.
export function levelled(named: Readonly<Record<string, string>> = {}): Fleet {
    const fleet = fixture();
    return {
        ...fleet,
        built: (name, call) => name.startsWith('settings.') || fleet.built(name, call),
        extensions: answered(
            once(fleet.extensions).map((one) => {
                const [summary, levels] = LEVELS[one.id] ?? [one.summary, UNSERVED];
                return { ...one, id: named[one.id] ?? one.id, levels, summary };
            }),
        ),
        run: async (call, answer) =>
            call.name.startsWith('settings.')
                ? await Promise.resolve({ kind: 'done', said: 'Set' })
                : await fleet.run(call, answer),
        standing: () => answered(UNSERVED),
    };
}
