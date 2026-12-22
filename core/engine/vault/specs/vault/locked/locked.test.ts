import { given } from '../../../../../kernel/confirmation/confirmation.ts';
import { background } from '../../../../../kernel/confirmation/context.ts';
import { held } from '../../../../../kernel/failure/failure.ts';
import { inProcess } from '../../../../../kernel/record/process.ts';
import { compose, keychainFile } from '../../../composition.ts';
import {
    authFailed,
    interactionNotAllowed,
    invalidOwnerEdit,
    Keys,
    unlike,
} from '../__setup__/keychain-door.adapter.ts';
import { ask, clock, newMac } from '../__setup__/mac.ts';

const here = given(background());
const name = 'deploy-token';
const file = '/keychains/login.keychain-db';
const unknownStatus = -34;

// value: a vault over the door's keychain acts, and the acts asked of it.
async function kept() {
    const door = new Keys();
    const shelf = inProcess();
    const mac = newMac();
    const { calls } = compose({
        clock,
        creation: async (_context, machine) => await Promise.resolve(`${machine}@20261130T000000Z`),
        field: mac.field,
        keychain: keychainFile(door, file),
        machines: async () => await Promise.resolve(['build']),
        presence: mac.presence,
        shelf,
    });
    await ask(calls, here, 'vault.add', { name });
    return { calls, door, shelf };
}

function told(error: Error | undefined): string {
    const failure = held(error);
    return `${failure?.mode.code ?? ''} | ${failure?.mode.when ?? ''} | ${failure?.repair ?? ''}`;
}

const changing = [
    ['vault.add', { name: 'other' }],
    ['vault.grant', { secret: name, to: 'build' }],
    ['vault.remove', { secret: name }],
] as const;

describe('locked', () => {
    test.each([authFailed, interactionNotAllowed])(
        'a keychain locked, as macOS numbers it %i, is said to be locked, to unlock and run again, and nothing changed',
        async (status) => {
            // Given - a secret kept, its keychain then locked
            const { calls, door, shelf } = await kept();
            const before = JSON.stringify(await shelf.all(here));
            door.refuses = { add: status, delete: status, holds: status };

            // When - each change is asked
            const said: string[] = [];
            for (const [call, input] of changing) {
                const { error } = await ask(calls, here, call, input);
                said.push(told(error));
            }

            // Then - each says locked and its next step, never that it may be incomplete, and the vault is as it was
            expect(said).toStrictEqual(
                changing.map(
                    () =>
                        "keychain.locked | this Mac's keychain is locked, so Spwn asked it nothing more and nothing changed | unlock it in Keychain Access, then run again",
                ),
            );
            expect(JSON.stringify(await shelf.all(here))).toBe(before);
            expect([...door.items.keys()]).toStrictEqual([`vault.${name}`]);
        },
    );

    test('a status Spwn does not know stays the general refusal, never a lock', async () => {
        // Given - a secret kept, its keychain then refusing by a number that names nothing here
        const { calls, door } = await kept();
        door.refuses = { add: unknownStatus, delete: unknownStatus, holds: unknownStatus };

        // When - each change is asked
        const said: string[] = [];
        for (const [call, input] of changing) {
            const { error } = await ask(calls, here, call, input);
            said.push(told(error));
        }

        // Then - each says it may be incomplete
        const general = said.filter((one) => /^vault\.no-keychain .*may be incomplete/u.test(one));
        expect(general).toHaveLength(changing.length);
    });

    test('a keychain that locks once a removal began never says that nothing changed', async () => {
        // Given - a secret kept, in a keychain that locks between the look and the delete
        const { calls, door } = await kept();
        door.refuses = { delete: authFailed };

        // When - it is removed
        const { error } = await ask(calls, here, 'vault.remove', { secret: name });

        // Then - the refusal says it may be incomplete, and what finishes it
        expect(told(error)).toMatch(/^vault\.no-keychain .*may be incomplete.*vault remove/u);
    });

    test('no repair of the vault tells to try a verb', async () => {
        // Given - an item unlike what was typed, a removal refused, and a removal left halfway
        const { calls, door } = await kept();
        door.add = async () => await Promise.resolve({ status: unlike });
        const added = await ask(calls, here, 'vault.add', { name: 'other' });
        door.refuses = { delete: invalidOwnerEdit };
        const removed = await ask(calls, here, 'vault.remove', { secret: name });
        const granted = await ask(calls, here, 'vault.grant', { secret: name, to: 'build' });

        // When - their repairs are read
        const repairs = [added, removed, granted].map((one) => held(one.error)?.repair ?? '');

        // Then - each names the command to run right after `try`
        const command = /^try `(?<named>spwn vault remove [a-z-]+ --yes)`/u;
        expect(repairs.map((one) => command.exec(one)?.groups?.named)).toStrictEqual([
            'spwn vault remove other --yes',
            `spwn vault remove ${name} --yes`,
            `spwn vault remove ${name} --yes`,
        ]);
    });
});
