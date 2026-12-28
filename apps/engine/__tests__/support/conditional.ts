import { calls, newMachine } from '@spwn/core/engine/extensiontest';
import { defineCall } from '@spwn/core/extension';
import { background } from '@spwn/core/kernel/confirmation/context';
import { wire } from '@spwn/core/kernel/schema/schema';

import { guarded, One } from '../../guarded.ts';
import { Operations } from '../../operations.ts';
import { kept } from './ground.ts';
import { found, states } from './lasting.ts';

const name = 'example.choose';

export function conditional() {
    const operations = new Operations({ now: () => 1 });
    const notices: string[] = [];
    const running: (readonly string[])[] = [];
    const choose = defineCall({
        declaration: {
            name,
            answers: wire.text(),
            errors: [],
            example: 'example choose green',
            inputs: { choice: { how: 'argument' } },
            lasts: 'operation',
            mark: 'confirm',
            summary: 'Choose a colour.',
            confirm: () => ({ consequence: 'choose amber' }),
            yesFor: ['amber'],
        },
        run: async (_context, machine, input) => {
            running.push(states(operations));
            return await Promise.resolve(`${input.choice} on ${machine.name()}`);
        },
    });
    const part = { name: 'example', summary: 'Choose a colour.', calls: [choose] };
    const hosted = calls(
        part,
        async (_context, machine) => await Promise.resolve(newMachine(machine, part)),
        undefined,
    );
    const handlers = guarded(new One(), background(), {
        calls: hosted,
        operations,
        log: kept(),
        now: () => 1,
        ended: (call) => {
            notices.push(call);
        },
    });
    return {
        call: found(handlers, name),
        name,
        notices,
        operations,
        running,
        amber: '{"machine":"dev","CHOICE":"amber"}',
        green: '{"choice":"green","machine":"amber"}',
    };
}
