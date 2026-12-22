import type { Handler } from '@spwn/core/kernel/call/call';
import { background } from '@spwn/core/kernel/confirmation/context';
import type { Context } from '@spwn/core/kernel/confirmation/context';
import { counted } from '@spwn/core/kernel/confirmation/counting';

import { guarded, One } from '../guarded.ts';
import { cleared, kept } from './__setup__/ground.ts';
import { read } from './__setup__/specimens.ts';

// value: a read that does what is given and never ends.
function waiting(does: (context: Context) => Promise<void>): Handler {
    return {
        ...read('waiting', does),
        invoke: async (context) => {
            await does(context);
            await Promise.withResolvers<undefined>().promise;
        },
    };
}

// value: what a read cut at its bound is refused with.
async function cut(does: (context: Context) => Promise<void>): Promise<string> {
    const [bounded] = guarded(new One(), background(), {
        calls: [waiting(does)],
        log: kept(),
        now: () => 0,
        read: {
            grace: 30_000,
            wait: async () => {
                await Bun.sleep(20);
            },
        },
    });
    try {
        await bounded?.invoke(background(), '{}', () => undefined);
        return 'answered';
    } catch (error) {
        return String(error);
    }
}

describe('waited', () => {
    afterEach(() => {
        cleared();
    });

    // invariant: a read cut at its bound names the machine it waited for and the program it had not answered, never the
    // program's words, which may hold what is the owner's.
    test('a read cut while a machine had not answered says which one, and what it waited for', async () => {
        // Given - a read whose machine answered one command and not the next
        const said = await cut(async (context) => {
            await counted(context, 'dev', ['uname', '-s'], async () => {
                await Promise.resolve();
            });
            await counted(context, 'dev', ['/usr/bin/apt-get', 'secret'], async () => {
                await Promise.withResolvers<undefined>().promise;
            });
        });

        // Then - refused by name, with the program and none of its words
        expect(said).toContain(
            'specimen.waiting after 30000 ms: dev had answered 1 command, and not `apt-get` yet',
        );
        expect(said).not.toContain('secret');
    });

    test('a read cut while no machine was asked says its name and its bound alone', async () => {
        // Given - a read that asks no machine
        const said = await cut(async () => {
            await Promise.resolve();
        });

        // Then - no machine is named
        expect(said).toMatch(/specimen\.waiting after 30000 ms(?!:)/u);
    });
});
