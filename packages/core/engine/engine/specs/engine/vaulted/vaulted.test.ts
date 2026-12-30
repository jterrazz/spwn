import { given } from '../../../../../kernel/confirmation/confirmation.ts';
import { background } from '../../../../../kernel/confirmation/context.ts';
import type { Context } from '../../../../../kernel/confirmation/context.ts';
import { personAsked, shownAs } from '../../../../../kernel/confirmation/known.ts';
import { from } from '../../../../../kernel/failure/mode.ts';
import type { FieldDoor } from '../../../../system/contract/local.ts';
import { Keychain } from '../../../__tests__/engine/keychain-door.adapter.ts';
import { memories } from '../../../__tests__/engine/memories.ts';
import { opened } from '../../../__tests__/engine/opened.ts';
import type { Run } from '../../../__tests__/engine/opened.ts';
import { fieldOf, loginOf, over } from '../../../composition.ts';
import type { Reach } from '../../../composition.ts';

const decoder = new TextDecoder();

// value: what the owner of the proof types, made here and kept nowhere else.
const typed = ['proof', 'words', 'never', 'said'].join('-');

type Door = Awaited<ReturnType<FieldDoor['typed']>>;

// value: the engine as a Mac composes it, over the doors of the system rather than the vault's own: the field answers
// what a proof says, as the addon's own Buffer, the keychain is a file held in memory, the owner accepts, and one machine, dev, lives there.
async function engine(answers: () => Promise<Door>): Promise<{
    readonly buffers: Uint8Array[];
    readonly calls: Awaited<ReturnType<typeof opened>>['calls'];
    readonly dev: { creation: string };
    readonly memory: ReturnType<typeof memories>;
    readonly reach: Reach;
    readonly run: Run;
}> {
    const dev = { creation: 'dev@20261130T000000Z' };
    const buffers: Uint8Array[] = [];
    const memory = memories();
    const holder: { reach?: Reach } = {};
    const core = over(
        {
            field: fieldOf({
                available: async () => await Promise.resolve(true),
                typed: async () => {
                    const told = await answers();
                    if ('value' in told) {
                        buffers.push(told.value);
                    }
                    return told;
                },
            }),
            home: {
                files: async () => await Promise.reject(new Error('no home in this proof')),
                path: '/Users/proof',
            },
            login: loginOf(new Keychain()),
            presence: { ask: async () => await Promise.resolve('accepted') },
            started: { pid: 0, since: '', socket: '' },
        },
        {
            fleet: (reach) => {
                holder.reach = reach;
                return {
                    ...memory.fleet,
                    creation: async (_context, name) =>
                        await Promise.resolve(dev.creation.replace('dev', name)),
                    names: async () => await Promise.resolve(['dev', 'lab']),
                };
            },
        },
    );
    const { calls, run } = await opened(core);
    const { reach } = holder;
    if (reach === undefined) {
        throw new TypeError('the machinery was handed no reach');
    }
    return { buffers, calls, dev, memory, reach, run };
}

// value: the yes of a person to the question that carried that mark.
function yes(seen: string): Context {
    const shown = shownAs(background(), seen);
    return given(shown);
}

describe('vaulted', () => {
    test('a value typed in the hidden field reaches the one machine it was granted to, and no answer, command or row says it', async () => {
        // Given - the engine of a Mac whose owner types a value
        const { buffers, dev, memory, reach, run } = await engine(
            async () => await Promise.resolve({ value: Buffer.from(typed) }),
        );

        // When - it is planned, added, granted and listed, then dev is made again under its id
        const said = [
            await run('vault', 'add', 'token', '--plan'),
            await run('vault', 'add', 'token'),
            await run('vault', 'grant', 'token', '--to', 'dev'),
            await run('vault', 'list'),
        ];
        const first = await memory.started(reach, 'dev');
        dev.creation = 'dev@20261201T000000Z';
        const second = await memory.started(reach, 'dev');
        said.push(await run('vault', 'list'));
        const rows = await reach.shelf.all(background());

        // Then - the first dev alone was delivered it, the field was shown once, and its bytes were overwritten
        expect(said.map(([exit]) => exit)).toStrictEqual([0, 0, 0, 0, 0]);
        expect([first === typed, second]).toStrictEqual([true, 'nothing']);
        expect(buffers.map((bytes) => bytes.some(Boolean))).toStrictEqual([false]);
        expect(said.slice(3).map(([, out]) => out.includes('"granted":["dev"]'))).toStrictEqual([
            true,
            false,
        ]);
        const surfaces = JSON.stringify([
            said,
            memory.words,
            rows.map((row) => decoder.decode(row.document)),
        ]);
        expect(surfaces).not.toContain(typed);
    });

    test('a field its owner closed keeps nothing, and says nothing was typed', async () => {
        // Given - the engine of a Mac whose owner closes the field
        const { reach, run } = await engine(async () => await Promise.resolve({ status: -89 }));

        // When - a value is asked
        const [exit, , refused] = await run('vault', 'add', 'token');
        const rows = await reach.shelf.all(background());

        // Then - the addition is refused, and the vault holds no row
        const kept = rows.filter((row) => row.store === 'vault.book');
        expect([exit, refused.split(':')[0], kept]).toStrictEqual([2, 'vault.blank', []]);
    });

    test('the yes a person gave to vault.remove stands for the grants they read', async () => {
        // Given - a secret granted to dev, a person asked at a terminal, then the secret granted to one more machine
        const { calls, run } = await engine(
            async () => await Promise.resolve({ value: Buffer.from(typed) }),
        );
        await run('vault', 'add', 'token');
        await run('vault', 'grant', 'token', '--to', 'dev');
        const told = async (asked: Context) => {
            const call = calls.find((one) => one.meta().name === 'vault.remove');
            try {
                await call?.invoke(asked, JSON.stringify({ secret: 'token' }));
                return { code: 'ran', seen: '' };
            } catch (error) {
                const { mode, seen } = from(error);
                return { code: mode.code, seen };
            }
        };
        const asked = await told(personAsked(background()));
        const [granted, , error] = await run('vault', 'grant', 'token', '--to', 'lab');
        const [, before] = await run('vault', 'list');

        // When - their yes comes back, then their yes to the question as it is now
        const refused = await told(yes(asked.seen));
        const [, after] = await run('vault', 'list');
        const ran = await told(yes(refused.seen));

        // Then - the first changed nothing, the second was heard, and no mark says a value
        expect([granted, error, refused.code, ran.code]).toStrictEqual([
            0,
            '',
            'confirmation.changed',
            'ran',
        ]);
        expect(after).toBe(before);
        expect(`${asked.seen}${refused.seen}`).not.toContain('token');
    });
});
