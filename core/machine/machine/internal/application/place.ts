import type { Ask, Block, Document } from '../../../../extension/page.ts';
import {
    ask,
    asks,
    asksNothing,
    pressed,
    said,
    table,
    text,
    tile,
    tiles,
} from '../../../../extension/page.ts';
import { ask as asked, Router } from '../../../../kernel/call/call.ts';
import type { Handler } from '../../../../kernel/call/call.ts';
import type { Context } from '../../../../kernel/confirmation/context.ts';
import type { Detail } from '../../contract/documents.ts';
import { exec, read, remove, ssh, start, stop } from '../../contract/machines.ts';
import type { Sized } from './gateway/host.ts';

// value: the two states of a machine a gesture of its place is offered in, as `machines.show` answers them.
const running = 'running';
const stopped = 'stopped';

function gesture(
    target: string,
    given: {
        readonly asks: Ask['asks'];
        readonly call: string;
        readonly label: string;
        readonly weight: string;
    },
): Ask {
    return {
        kind: 'call',
        asks: given.asks,
        call: given.call,
        label: given.label,
        target,
        weight: given.weight,
    };
}

// value: what a machine that runs is reached by from the body of its place: one command run there with its output
// shown, asking nothing; the window makes it through its own command line, `machines exec`, which the engine judges as
// it judges the terminal's (plan amendment 140 (c)). Its terminal is the main button of the head, as the approved demo
// draws it (plan amendment 145 (a), D24).
function reached(machine: string): Block {
    const reach = (call: string, label: string, weight: string): Ask =>
        ask({ asks: asks({ kind: asksNothing }), call, label, target: machine, weight });
    return table({
        columns: ['Reach it', ''],
        none: 'Nothing reaches this machine.',
        rows: [
            [
                text({ quiet: true, text: 'One command, its output shown here' }),
                pressed({ action: reach(exec.name, 'Run a command', 'plain') }),
            ],
        ],
        title: 'Reach it',
    });
}

// value: a state as a tile says it, its first letter raised, as the demo draws "Running".
function figured(state: string): string {
    return state.charAt(0).toUpperCase() + state.slice(1);
}

// invariant: the presenter is pure: it folds what `machines.show` answered into the page of the machine's place, and
// says nothing the answer did not give. It opens on its tiles, its state first, and closes on its facts, as the approved
// demo draws a machine's home (plan amendment 145 (a), D8); the engine lays in what only it reads between the two. Its head offers the gestures of the machine's life the command line has, each
// made on the machine it was read for and asking what its declaration asks: Start on a machine that is stopped,
// asking nothing; Stop on one that runs, asking a yes; Delete on any, asking its name typed again. The engine judges
// each when it is made, and what it refuses is said in its words. A machine that runs is reached from its body, by a
// terminal and by one command. Every gesture is made on the machine's id; the page says its name, and its id among
// its facts.
export function place(detail: Detail): Document {
    const actions: Ask[] = [];
    if (detail.state === stopped) {
        actions.push(
            gesture(detail.id, {
                asks: { kind: 'none' },
                call: start.name,
                label: 'Start',
                weight: 'primary',
            }),
        );
    }
    if (detail.state === running) {
        actions.push(
            gesture(detail.id, {
                asks: { kind: 'none' },
                call: ssh.name,
                label: 'Open terminal',
                weight: 'primary',
            }),
            gesture(detail.id, {
                asks: { kind: 'yes' },
                call: stop.name,
                label: 'Stop',
                weight: 'plain',
            }),
        );
    }
    actions.push(
        gesture(detail.id, {
            asks: { kind: 'name', input: remove.names },
            call: remove.name,
            label: 'Delete',
            weight: 'danger',
        }),
    );
    const state = said({ figure: figured(detail.state) });
    return {
        actions,
        blocks: [
            tiles({ tiles: [tile({ reads: state, title: 'State' })] }),
            ...(detail.state === running ? [reached(detail.id)] : []),
            {
                kind: 'facts',
                facts: [
                    { label: 'Name', value: { kind: 'text', quiet: false, text: detail.name } },
                    { label: 'Id', value: { kind: 'text', quiet: true, text: detail.id } },
                    { label: 'State', value: { kind: 'text', quiet: false, text: detail.state } },
                ],
                title: 'Facts',
            },
        ],
        says: `${detail.name} · ${detail.state}`,
    };
}

// value: what the engine reads of a machine through `machines.show`, asked of the calls it is handed: the page of its
// place, the size what runs it holds now (plan amendment 151), and whether it is stopped now, so nothing is read on it
// while it is (plan amendment 140 (c)). The calls are held by one router of their own.
export function shownBy(calls: readonly Handler[]): {
    readonly place: (context: Context, name: string) => Promise<Document>;
    readonly sized: (context: Context, name: string) => Promise<Sized>;
    readonly stopped: (context: Context, name: string) => Promise<boolean>;
} {
    const shows = new Router();
    shows.list(...calls);
    const shown = async (context: Context, name: string): Promise<Detail> =>
        await asked(context, shows, read, { name });
    return {
        place: async (context, name) => place(await shown(context, name)),
        sized: async (context, name) => {
            const { cpus, memory } = await shown(context, name);
            return {
                ...(cpus === undefined ? {} : { cpus }),
                ...(memory === undefined ? {} : { memory }),
            };
        },
        stopped: async (context, name) => {
            const { state } = await shown(context, name);
            return state === stopped;
        },
    };
}
