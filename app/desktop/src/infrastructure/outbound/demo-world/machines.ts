import type { Asked } from '../../../application/gateway/engine.ts';
import type {
    Action,
    Block,
    Card,
    PageDocument,
    Tile,
} from '../../../application/page/document.ts';
import { badge, call, count, gigabytes, opening, pressed, quiet } from './cells.ts';
import { housed, HOUSES } from './houses.ts';
import type { Check, House } from './houses.ts';
import { machinefile, plugins } from './rooms.ts';
import { libraried } from './shelves.ts';

/**
 * What a page of a house is handed: the page of the extension that declares a check, by the name of the check;
 * the glances the extensions of Machine declare, each with the page of its extension; and the sections of its tree.
 */
export type Around = {
    readonly checked: (check: string) => string | undefined;
    readonly glanced: readonly { readonly glance: string; readonly page: string }[];
    readonly sections: readonly Card[];
};

// invariant: the health of a house is its first check, whether it answers, then a row for each glance an extension
// invariant: of Machine declares that the house reads, opening that extension's page, then its other checks.
function checks(house: House, around: Around): Check[] {
    const [first, ...rest] = house.health;
    const contributed = around.glanced.flatMap(({ glance, page }): Check[] => {
        const read = house.glances?.[glance];
        return read === undefined
            ? []
            : [
                  {
                      label: 'Open',
                      read: read.read,
                      state: read.state,
                      tone: 'ok',
                      way: { kind: 'opens', page },
                  },
              ];
    });
    return first === undefined ? contributed : [first, ...contributed, ...rest];
}

function led(check: Check, house: House, around: Around): Action | undefined {
    switch (check.way.kind) {
        case 'call': {
            return call(check.label, check.way.call, { target: house.name });
        }
        case 'checked': {
            const page = around.checked(check.way.check);
            return page === undefined ? undefined : opening(check.label, page);
        }
        case 'library': {
            return opening(check.label, libraried('machine'));
        }
        case 'none': {
            return undefined;
        }
        case 'opens': {
            return opening(check.label, check.way.page);
        }
    }
}

function removal(house: House): Action {
    const disk = house.facts.find((known) => known.label === 'Disk')?.value;
    const kept = disk?.kind === 'amount' ? ` (${String(disk.amount.value)} GB)` : '';
    return call('Delete', 'machines.delete', {
        asks: {
            detail: `Its disk${kept} and everything on it that its Machinefile does not declare are lost. The Machinefile stays, so the machine can be made again.`,
            kind: 'name',
            label: 'Delete the machine',
            title: `Delete ${house.name}?`,
        },
        target: house.name,
        weight: 'danger',
    });
}

function acts(house: House): Action[] {
    if (house.on === undefined) {
        const terminal = call('Open terminal', 'machines.ssh', { target: house.name });
        return house.name === 'This Mac'
            ? [call('New machine', 'machines.create', { weight: 'primary' }), terminal]
            : [terminal];
    }
    if (house.badge.text === 'Stopped') {
        return [
            call('Start', 'machines.start', { target: house.name, weight: 'primary' }),
            removal(house),
        ];
    }
    return [
        call('Open terminal', 'machines.ssh', { target: house.name, weight: 'primary' }),
        call('Stop', 'machines.stop', {
            asks: {
                detail: 'What runs on it stops. Its disk is kept, and it starts again as it was.',
                kind: 'yes',
                label: 'Stop the machine',
                title: `Stop ${house.name}?`,
            },
            target: house.name,
        }),
        removal(house),
    ];
}

function told(title: string, figure: string, line: string): Tile {
    return { line, reads: { figure, kind: 'said', words: '' }, series: undefined, title };
}

function counted(title: string, value: number, line: string): Tile {
    return { line, reads: { amount: count(value), kind: 'amount' }, series: undefined, title };
}

const INSTALLED: Tile = {
    line: 'installed',
    reads: { amount: gigabytes(32), kind: 'amount' },
    series: undefined,
    title: 'Memory',
};

function summary(house: House, hosted: readonly House[]): Tile[] {
    const [kind = ''] = house.says.split(' · ');
    const needs = house.health.filter((check) => check.tone === 'warn').length;
    const middle =
        house.on === undefined
            ? [
                  counted(
                      'Machines',
                      hosted.length,
                      `${String(hosted.filter((known) => known.badge.text === 'Running').length)} running`,
                  ),
                  INSTALLED,
              ]
            : [
                  told('Its file', 'Drifted', `${house.follows ?? ''} · 2 lines differ`),
                  counted('Plugins', 4, '1 not in its file'),
              ];
    return [
        told('State', house.badge.text, kind),
        ...middle,
        counted('Needs you', needs, needs === 0 ? 'nothing' : 'see Health below'),
    ];
}

function need(house: House, around: Around): Block[] {
    const check = house.health.findLast((known) => known.tone === 'warn');
    if (check === undefined) {
        return [];
    }
    const action = led(check, house, around);
    return [
        {
            detail: `${check.read}.`,
            kind: 'notice',
            title: check.state,
            tone: 'warn',
            ...(action === undefined ? {} : { action }),
        },
    ];
}

function health(house: House, around: Around): Block {
    return {
        columns: ['Check', 'What was read', ''],
        kind: 'table',
        none: 'No check was read.',
        rows: checks(house, around).map((check) => {
            const action = led(check, house, around);
            return [
                badge(check.tone, check.state),
                quiet(check.read),
                action === undefined ? quiet('') : pressed(action),
            ];
        }),
        title: 'Health',
    };
}

function carded(house: House): Card {
    return {
        badge: house.badge,
        label: house.name,
        line: house.carded ?? house.says,
        mark: house.colour ?? 'mac',
        nested: house.colour !== undefined,
        opens: housed(house.name),
        ...(house.figures === undefined ? {} : { figures: house.figures }),
        ...(house.preview === undefined ? {} : { preview: house.preview }),
    };
}

function home(house: House, around: Around): PageDocument {
    const hosted = HOUSES.filter((known) => known.on === house.name);
    const inside: Block[] =
        house.on === undefined
            ? [
                  {
                      across: 2,
                      aside: { kind: 'text', quiet: true, text: 'click one to enter it' },
                      cards: hosted.map((known) => carded(known)),
                      kind: 'cards',
                      title: `Machines on ${house.name}`,
                  },
              ]
            : [];
    const sections: Block[] =
        house.on === undefined
            ? []
            : [{ across: 3, cards: around.sections, kind: 'cards', title: 'Sections' }];
    return {
        actions: acts(house),
        blocks: [
            ...need(house, around),
            { kind: 'tiles', tiles: summary(house, hosted) },
            ...inside,
            health(house, around),
            ...sections,
            { facts: house.facts, kind: 'facts', title: 'Facts' },
        ],
        says: house.says,
    };
}

/**
 * A page of a Mac or a machine, as the reference draws it: its first, Home, under no name; its plugins, under the
 * tab asked; and its Machinefile. Any other name has no document.
 */
export function lodge(
    kept: House,
    room: string,
    asked: Asked,
    around: Around,
): PageDocument | undefined {
    switch (room) {
        case '': {
            return home(kept, around);
        }
        case 'machinefile': {
            return machinefile(kept);
        }
        case 'plugins': {
            return plugins(kept, asked);
        }
        default: {
            return undefined;
        }
    }
}
