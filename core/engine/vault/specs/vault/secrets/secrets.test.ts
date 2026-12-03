import { given } from '../../../../../kernel/confirmation/confirmation.ts';
import { background } from '../../../../../kernel/confirmation/context.ts';
import { held } from '../../../../../kernel/failure/failure.ts';
import { inProcess } from '../../../../../kernel/record/process.ts';
import { hold } from '../../../../../kernel/secret/value.ts';
import type { Command } from '../../../../system/contract/local.ts';
import { compose, keychainFile } from '../../../composition.ts';
import { Field } from '../__setup__/field.ts';
import { ask, clock, code, typed } from '../__setup__/mac.ts';
import { Presence } from '../__setup__/presence.ts';
import { Runner } from '../__setup__/runner.adapter.ts';
import { security, SecurityTool } from '../__setup__/security.ts';
import { Alarm } from '../__setup__/timer.adapter.ts';

const context = background();
const decoder = new TextDecoder();
const clear = decoder.decode(typed);
const told = Buffer.from(typed).toString('base64');
const file = '/tmp/t1-vault-proof/login.keychain-db';

// value: the clock the proofs bound `security` by, never rung: every run of theirs answers before the bound.
const alarm = new Alarm();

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

// value: a `security` that says back on its errors what it was told, line and arguments, and fails every act.
function echoing(): SecurityTool {
    return new SecurityTool((command: Command) => ({
        errors: `security: ${(command.args ?? []).join(' ')} "${decoder.decode(command.input?.reveal())}"\n`,
        exit: 1,
        output: '',
    }));
}

// value: programs of a Mac that cannot run `security`, and say on their failure the value they were handed.
function failing(): Runner {
    return new Runner({
        '/usr/bin/security': (command) => {
            throw new Error(
                `could not run: ${decoder.decode(command.input?.reveal())} ${clear} ${told}`,
            );
        },
    });
}

function leaks(text: string): readonly string[] {
    return [clear, told].filter((word) => text.includes(word));
}

describe('secrets', () => {
    test('no failure of the keychain carries the value, in its text, its cause or its print', async () => {
        // Given - a `security` that says back what it is told, and programs that cannot run it and say the value
        const echoed = keychainFile(security(echoing()), file, alarm);
        const broken = keychainFile(failing(), file, alarm);
        const value = hold('deploy-token', typed);

        // When - every act of the keychain fails, by each
        const errors: unknown[] = [];
        for (const keys of [echoed, broken]) {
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

        // Then - each failed, and none says the value, in clear or as told, however it is printed
        expect(errors.map((one) => one instanceof Error)).toStrictEqual(errors.map(() => true));
        expect(errors.flatMap((one) => leaks(printed(one)))).toStrictEqual([]);
        expect(printed(errors[0])).toContain(
            'the keychain refused to keep vault.deploy-token (exit 1)',
        );
        expect(printed(errors[4])).toContain('could not run');
    });

    test('a value of words too short to be withheld alone is withheld whole when it is said back in clear', async () => {
        // Given - a value of short words, and a `security` that says it back in clear on its errors
        const plain = new TextEncoder().encode('a b c d e f');
        const tool = new SecurityTool(() => ({
            errors: 'add-generic-password: [a b c d e f]\n',
            exit: 1,
            output: '',
        }));
        const keys = keychainFile(security(tool), file, alarm);

        // When - the value is kept
        const error = await thrownBy(async () => {
            await keys.keep(context, 'vault.deploy-token', hold('x', plain));
        });

        // Then - what security said is told with the value withheld
        expect(error instanceof Error ? error.message : '').toBe(
            'the keychain refused to keep vault.deploy-token (exit 1): add-generic-password: [withheld]',
        );
    });

    test('a value read back otherwise than it was kept is refused, and the refusal says no value', async () => {
        // Given - a `security` that takes every line and answers another value than the one told
        const other = Buffer.from('another value').toString('base64');
        const tool = new SecurityTool(() => ({ errors: '', exit: 0, output: `${other}\n` }));
        const keys = keychainFile(security(tool), file, alarm);

        // When - a value is kept
        const error = await thrownBy(async () => {
            await keys.keep(context, 'vault.deploy-token', hold('x', typed));
        });

        // Then - it is refused by the item's name alone
        expect(error instanceof Error ? error.message : '').toBe(
            'the keychain did not keep vault.deploy-token',
        );
        expect(leaks(printed(error))).toStrictEqual([]);
    });

    test('no failure of the vault carries the value, and no command it ran prints it', async () => {
        // Given - a vault whose keychain says back what it is told, and fails
        const programs = security(echoing());
        const vault = compose({
            clock,
            field: new Field(typed),
            keychain: keychainFile(programs, file, alarm),
            presence: new Presence(),
            shelf: inProcess(),
        });

        // When - a secret is added
        const added = await ask(vault.calls, given(context), 'vault.add', { name: 'deploy-token' });

        // Then - it is refused, `vault.no-keychain`, and no print of the failure or of a command it ran says the value
        const commands = programs.asked.map((one) => `${Bun.inspect(one)} ${JSON.stringify(one)}`);
        expect(code(added.error)).toBe('vault.no-keychain');
        expect(leaks(printed(added.error))).toStrictEqual([]);
        expect(commands.flatMap((one) => leaks(one))).toStrictEqual([]);
    });

    test('a secret delivered prints, formats and marshals as its name alone', async () => {
        // Given - a vault that keeps a secret granted to build, through the fake `security`
        const programs = security(new SecurityTool());
        const vault = compose({
            clock,
            field: new Field(typed),
            keychain: keychainFile(programs, file, alarm),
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
        const delivered = await vault.deliver(context, 'build', 'deploy-token');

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
