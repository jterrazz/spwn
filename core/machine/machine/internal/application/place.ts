import type { Ask, Document } from '../../../../extension/page.ts';
import type { Detail } from '../../contract/documents.ts';
import { remove, start, stop } from '../../contract/machines.ts';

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

// invariant: the presenter is pure: it folds what `machines.show` answered into the page of the machine's place, and
// says nothing the answer did not give. Its head offers the gestures of the machine's life the command line has, each
// made on the machine it was read for and asking what its declaration asks: Start on a machine that is stopped,
// asking nothing; Stop on one that runs, asking a yes; Delete on any, asking its name typed again. The engine judges
// each when it is made, and what it refuses is said in its words.
export function place(detail: Detail): Document {
    const actions: Ask[] = [];
    if (detail.state === stopped) {
        actions.push(
            gesture(detail.name, {
                asks: { kind: 'none' },
                call: start.name,
                label: 'Start',
                weight: 'primary',
            }),
        );
    }
    if (detail.state === running) {
        actions.push(
            gesture(detail.name, {
                asks: { kind: 'yes' },
                call: stop.name,
                label: 'Stop',
                weight: 'plain',
            }),
        );
    }
    actions.push(
        gesture(detail.name, {
            asks: { kind: 'name', input: remove.names },
            call: remove.name,
            label: 'Delete',
            weight: 'danger',
        }),
    );
    return {
        actions,
        blocks: [
            {
                kind: 'facts',
                facts: [
                    { label: 'Name', value: { kind: 'text', quiet: false, text: detail.name } },
                    { label: 'State', value: { kind: 'text', quiet: false, text: detail.state } },
                ],
                title: 'Machine',
            },
        ],
        says: `${detail.name} · ${detail.state}`,
    };
}
