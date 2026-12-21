import { given } from '../../../../../kernel/confirmation/confirmation.ts';
import { background } from '../../../../../kernel/confirmation/context.ts';
import { held } from '../../../../../kernel/failure/failure.ts';
import { inProcess } from '../../../../../kernel/record/process.ts';
import { hold } from '../../../../../kernel/secret/value.ts';
import type { Kept, KeychainDoor } from '../../../../system/contract/local.ts';
import { compose, keychainFile } from '../../../composition.ts';
import { Field } from '../__setup__/field.ts';
import { Keys, notFound } from '../__setup__/keychain-door.adapter.ts';
import { ask, clock, code, typed } from '../__setup__/mac.ts';
import { Presence } from '../__setup__/presence.ts';

const context = background();
const decoder = new TextDecoder();
const clear = decoder.decode(typed);
const told = Buffer.from(typed).toString('base64');
const file = '/tmp/t1-vault-proof/login.keychain-db';

// value: every way a failure is printed: its message, its text, what an inspector and a serialiser show of it, what
// it says its cause said, and its cause's own message.
function printed(error: unknown): string {
    const failure = held(error);
    const cause = failure?.unwrap();
    return [
        error instanceof Error ? error.message : '',
        String(error),
        Bun.inspect(error),
        JSON.stringify(error),
        failure?.said() ?? '',
        cause instanceof Error ? `${cause.message} ${Bun.inspect(cause)}` : String(cause),
    ].join('\n');
}

async function thrownBy(act: () => Promise<unknown>): Promise<unknown> {
    try {
        await act();
    } catch (error) {
        return error;
    }
    return undefined;
}

// value: a door that fails every act rather than answer it, saying what `said` makes of the value it was handed.
function failing(said: (value: string) => string): KeychainDoor {
    const fail = async (value = ''): Promise<Kept<never>> =>
        await Promise.reject(new Error(said(value)));
    return {
        delete: async () => await fail(),
        forget: async () => await fail(),
        keep: async (_path, _item, value) => await fail(decoder.decode(value)),
        read: async () => await fail(),
    };
}

// value: a door that fails, saying on its failure the value it was handed.
function saying(): KeychainDoor {
    return failing((value) => `could not run: ${value}`);
}

function leaks(text: string): readonly string[] {
    return [clear, told].filter((word) => text.includes(word));
}

describe('secrets', () => {
    test('no failure of the keychain carries the value, in its text, its cause or its print', async () => {
        // Given - a door that refuses every act with a status, and a door that fails saying the value
        const refusing = new Keys();
        refusing.refuses = { delete: -34, forget: -34, keep: -34, read: -34 };
        const value = hold('deploy-token', typed);

        // When - every act of the keychain fails, through each
        const errors: unknown[] = [];
        for (const keys of [keychainFile(refusing, file), keychainFile(saying(), file)]) {
            const acts: readonly (() => Promise<unknown>)[] = [
                async () => {
                    await keys.keep(context, 'vault.deploy-token', value);
                },
                async () => await keys.open(context, 'vault.deploy-token'),
                async () => {
                    await keys.drop(context, 'vault.deploy-token');
                },
                async () => await keys.forget(context),
            ];
            for (const act of acts) {
                errors.push(await thrownBy(act));
            }
        }

        // Then - each failed, and none says the value, in clear or as base64, however it is printed
        expect(errors.map((one) => one instanceof Error)).toStrictEqual(errors.map(() => true));
        expect(errors.flatMap((one) => leaks(printed(one)))).toStrictEqual([]);
        expect(printed(errors[0])).toContain(
            'the keychain refused to keep vault.deploy-token (status -34)',
        );
        expect(printed(errors[4])).toContain('could not run');
    });

    test('a value of words too short to be withheld alone is withheld whole when it is said back in clear', async () => {
        // Given - a value of short words, and a door that holds no item and says the value back in clear on its failure
        const plain = new TextEncoder().encode('a b c d e f');
        const keys = keychainFile(
            {
                ...failing((value) => `add-generic-password: [${value}]`),
                read: async () => await Promise.resolve({ status: notFound }),
            },
            file,
        );

        // When - the value is kept
        const error = await thrownBy(async () => {
            await keys.keep(context, 'vault.deploy-token', hold('x', plain));
        });

        // Then - what the door said is told with the value withheld
        expect(error instanceof Error ? error.message : '').toBe(
            'add-generic-password: [withheld]',
        );
    });

    test('no failure of the vault carries the value, and no act of the door it asked prints it', async () => {
        // Given - a vault whose keychain fails, saying the value it was handed
        const vault = compose({
            clock,
            field: new Field(typed),
            keychain: keychainFile(saying(), file),
            presence: new Presence(),
            shelf: inProcess(),
        });

        // When - a secret is added
        const added = await ask(vault.calls, given(context), 'vault.add', { name: 'deploy-token' });

        // Then - it is refused, `vault.no-keychain`, and no print of the failure says the value
        expect(code(added.error)).toBe('vault.no-keychain');
        expect(leaks(printed(added.error))).toStrictEqual([]);
    });

    test('a secret delivered prints, formats and marshals as its name alone', async () => {
        // Given - a vault that keeps a secret granted to build, through the fake door
        const creation = 'build@20261130T000000Z';
        const consumer = 'github';
        let delivered = hold('empty', undefined);
        const vault = compose({
            clock,
            access: {
                target: async () =>
                    await Promise.resolve({
                        creation,
                        consumer,
                        throwaway: false,
                        expires: clock.now().getTime() + 60_000,
                    }),
                github: async (_context, _start, value) => {
                    delivered = value;
                    await Promise.resolve();
                },
            },
            field: new Field(typed),
            keychain: keychainFile(new Keys(), file),
            machines: async () => await Promise.resolve(['build']),
            presence: new Presence(),
            shelf: inProcess(),
        });
        await ask(vault.calls, given(context), 'vault.add', { name: 'deploy-token' });
        await ask(vault.calls, given(context), 'vault.grant', {
            secret: 'deploy-token',
            to: 'build',
        });

        // When - it is delivered
        await vault.start(context, {
            creation,
            consumer,
            machine: 'build',
            name: 'deploy-token',
            started: true,
        });

        // Then - it opens to the value, and every print of it says its name alone
        expect(decoder.decode(delivered.reveal())).toBe(clear);
        expect([
            String(delivered),
            JSON.stringify(delivered),
            Bun.inspect(delivered),
        ]).toStrictEqual([
            'vault:deploy-token',
            '"vault:deploy-token"',
            'secret.Value("vault:deploy-token")',
        ]);
    });
});
