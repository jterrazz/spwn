import { defineCall } from '../../../../../extension/bind.ts';
import { machineSpace } from '../../../../../extension/extension.ts';
import type { Extension } from '../../../../../extension/extension.ts';
import { serve } from '../../../../../kernel/command/wire.ts';
import { background } from '../../../../../kernel/confirmation/context.ts';
import { wire } from '../../../../../kernel/schema/schema.ts';
import { calls } from '../../../../host/host.ts';
import { newMachine } from '../../../../specs/extensiontest/__setup__/machine.adapter.ts';

// value: what a strike answers: the machine it was made on.
const strike = {
    answers: wire.document('', { machine: wire.text() }),
    confirm: () => ({ consequence: 'the machine struck' }),
    errors: [],
    example: 'aimed strike --on dev --confirm dev',
    inputs: {},
    mark: 'confirm',
    name: 'aimed.strike',
    summary: 'Strike the machine named.',
} as const;

// value: a part of the proofs whose one call is confirmed by the name of the machine it acts on.
function aimed(): Extension {
    return {
        calls: [
            defineCall({
                declaration: strike,
                run: async (_context, machine) =>
                    await Promise.resolve({ machine: machine.name() }),
                command: {
                    names: true,
                    on: 'machine',
                    plans: true,
                    question: {
                        detail: 'The machine is struck.',
                        loses: 'Nothing.',
                        title: 'Strike the machine?',
                    },
                    refuses: [],
                },
            }),
        ],
        name: 'aimed',
        space: machineSpace,
        summary: 'A part of the proofs that strikes the machine named.',
    };
}

const encoder = new TextEncoder();
const decoder = new TextDecoder();

// value: one connection as the engine serves it: the line asked, and every line written back.
async function served(asked: string, handlers: Parameters<typeof serve>[2]): Promise<string> {
    let unread: Uint8Array | undefined = encoder.encode(`${asked}\n`);
    let told = '';
    await serve(
        background(),
        {
            read: async () => {
                const next = unread;
                unread = undefined;
                return await Promise.resolve(next);
            },
            write: (bytes) => {
                told += decoder.decode(bytes);
            },
        },
        handlers,
    );
    return told;
}

describe('aimed', () => {
    test('testTheMachineAHostOpensIsTheOneTheNameTypedMatched', async () => {
        // Given - the calls of the part, each machine it opens written down, on a Mac named macbook
        const opened: string[] = [];
        const handlers = calls(
            aimed(),
            async (_context, name) => {
                opened.push(name);
                return await Promise.resolve(newMachine(name, aimed()));
            },
            async () => await Promise.resolve(['macbook', true] as const),
        );
        const lines = [
            '{"call":"aimed.strike","input":{"machine":"dev","machine":null},"typed":"dev"}',
            '{"call":"aimed.strike","input":{"machine":"prod","Machine":"dev"},"typed":"dev"}',
            '{"call":"aimed.strike","input":{"Machine":"dev"},"typed":"dev"}',
            '{"call":"aimed.strike","input":{"machine":"dev"},"typed":"dev"}',
        ];

        // When - each line is served on a connection of its own
        const told: (readonly [boolean, readonly string[]])[] = [];
        for (const [at, line] of lines.entries()) {
            opened.length = 0;
            const answer = await served(line, handlers);
            const want = at < 2 ? '"code":"call.bad-input"' : '{"answer":{"machine":"dev"}}';
            told.push([answer.includes(want), [...opened]]);
        }

        // Then - a machine named twice is refused before any is opened, and a key in another case opens the one typed
        expect(told).toStrictEqual([
            [true, []],
            [true, []],
            [true, ['dev']],
            [true, ['dev']],
        ]);
    });
});
