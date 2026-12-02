import type { Asked, Block, PageDocument, Setting } from '@spwn/core/extension/display';

import { call, quiet } from '../../../../src/infrastructure/outbound/demo/cells.ts';
import { EVERY } from './scoped.ts';

// value: the Macs a scope of the Awake page picks one of, and how long a Mac can be kept awake, each by its words and
// value: the duration its command takes.
const MACS = ['This Mac', 'Mac mini'] as const;
const KEPT = [
    ['30 min', '30m'],
    ['1 h', '1h'],
    ['4 h', '4h'],
    ['24 h', '24h'],
] as const;

type Mac = (typeof MACS)[number];
type Flags = { readonly battery?: boolean; readonly lid?: boolean };

// value: what each Mac of the accepted Awake page holds: how long it is kept, by the words of its option, and
// value: whether it stays awake with its lid closed and on battery, when it has either.
const HOLDS: Readonly<Record<Mac, Flags & { readonly kept?: string }>> = {
    'Mac mini': {},
    'This Mac': { battery: false, kept: '4 h', lid: true },
};

// value: what the accepted Awake page says of the keep-awake This Mac holds, and of each machine by the Mac it follows.
const NOW: readonly (readonly [label: string, value: string])[] = [
    ['Kept for', '4 h, since 14:02'],
    ['Ends', '18:02'],
    ['Lid closed', 'stays awake'],
    ['Unplugged', 'ends it'],
];
const FOLLOWING: readonly {
    readonly follows: Mac;
    readonly name: string;
    readonly says: string;
}[] = [
    { follows: 'This Mac', name: 'linux-dev', says: 'awake with This Mac' },
    { follows: 'This Mac', name: 'macos-dev', says: 'awake with This Mac' },
    { follows: 'Mac mini', name: 'demo', says: 'sleeps with Mac mini' },
];

function kept(flags: Flags, duration: string): Readonly<Record<string, string>> {
    return {
        for: duration,
        ...(flags.lid === true ? { lid: 'true' } : {}),
        ...(flags.battery === true ? { battery: 'true' } : {}),
    };
}

function lasting(mac: Mac): Setting {
    const holds = HOLDS[mac];
    return {
        control: {
            kind: 'choice',
            options: [
                {
                    action: call('Off', 'awake.off', { target: mac }),
                    picked: holds.kept === undefined,
                },
                ...KEPT.map(([words, duration]) => ({
                    action: call(words, 'awake.keep', {
                        arguments: kept(holds, duration),
                        target: mac,
                    }),
                    picked: holds.kept === words,
                })),
            ],
        },
        detail:
            holds.lid === undefined
                ? 'A Mac mini has no lid and no battery'
                : 'From 1 minute to 24 hours, then it ends by itself',
        label: 'Keep awake',
    };
}

// invariant: every control of a Mac makes a call of the accepted command line on that Mac: Off is `awake off`, a
// invariant: duration is `awake keep` with the switches it holds, and a switch keeps it as long, that switch turned.
function settings(mac: Mac): Setting[] {
    const holds = HOLDS[mac];
    const duration = KEPT.find(([words]) => words === holds.kept)?.[1] ?? KEPT[0][1];
    const switched = (label: string, detail: string, on: boolean, turned: Flags): Setting => ({
        control: {
            kind: 'switch',
            on,
            press: call(label, 'awake.keep', { arguments: kept(turned, duration), target: mac }),
        },
        detail,
        label,
    });
    return [
        lasting(mac),
        ...(holds.lid === undefined
            ? []
            : [
                  switched(
                      'Also with the lid closed',
                      'Otherwise closing the lid ends it',
                      holds.lid,
                      {
                          ...holds,
                          lid: !holds.lid,
                      },
                  ),
              ]),
        ...(holds.battery === undefined
            ? []
            : [
                  switched('Also on battery', 'Otherwise unplugging ends it', holds.battery, {
                      ...holds,
                      battery: !holds.battery,
                  }),
              ]),
    ];
}

function facts(title: string, said: readonly (readonly [string, string])[]): Block {
    return {
        facts: said.map(([label, value]) => ({ label, value: quiet(value) })),
        kind: 'facts',
        title,
    };
}

function form(mac: Mac): Block {
    return {
        aside:
            HOLDS[mac].kept === undefined
                ? { kind: 'badge', text: 'Sleeps normally', tone: 'plain' }
                : { kind: 'badge', text: 'Awake · 3 h 12 min left', tone: 'ok' },
        kind: 'form',
        rows: settings(mac),
        title: mac,
    };
}

/** The page of Awake: how each Mac shown is kept from sleeping, and the machines that follow it. */
export function awake(asked: Asked): PageDocument {
    const picked = MACS.find((mac) => mac === asked.scope) ?? EVERY;
    const shown: readonly Mac[] = MACS.filter((mac) => picked === EVERY || mac === picked);
    return {
        actions: [call('End now', 'awake.off', { target: 'This Mac', weight: 'danger' })],
        blocks: [
            {
                kind: 'split',
                main: shown.map((mac) => form(mac)),
                side: [
                    ...(shown.includes('This Mac') ? [facts('Now on This Mac', NOW)] : []),
                    facts(
                        'Its machines',
                        FOLLOWING.filter((row) => shown.includes(row.follows)).map(
                            (row) => [row.name, row.says] as const,
                        ),
                    ),
                ],
            },
        ],
        says: 'Keeps a Mac from sleeping while Spwn is open. A machine follows its Mac.',
        scope: {
            options: [
                { id: EVERY, label: 'All Macs' },
                ...MACS.map((mac) => ({ id: mac, label: mac })),
            ],
            picked,
        },
    };
}
