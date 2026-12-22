import { background } from '../../../../../kernel/confirmation/context.ts';
import type { FieldDoor } from '../../../../system/contract/local.ts';
import { fieldOf, loginOf, over } from '../../../composition.ts';
import type { Reach } from '../../../composition.ts';
import { Keychain } from '../__setup__/keychain-door.adapter.ts';
import { opened } from '../__setup__/opened.ts';
import type { Run } from '../__setup__/opened.ts';

const decoder = new TextDecoder();

// value: what the owner of the proof types, made here and kept nowhere else.
const typed = ['proof', 'words', 'never', 'said'].join('-');

type Door = Awaited<ReturnType<FieldDoor['typed']>>;

// value: the engine as a Mac composes it, over the doors of the system rather than the vault's own: the field answers
// what a proof says, as the addon's own Buffer, the keychain is a file held in memory, the owner accepts, and one machine, dev, lives there.
async function engine(answers: () => Promise<Door>): Promise<{
    readonly buffers: Uint8Array[];
    readonly dev: { creation: string };
    readonly reach: Reach;
    readonly run: Run;
}> {
    const dev = { creation: 'dev@20261130T000000Z' };
    const buffers: Uint8Array[] = [];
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
                    creation: async () => await Promise.resolve(dev.creation),
                    names: async () => await Promise.resolve(['dev']),
                };
            },
        },
    );
    const { run } = await opened(core);
    const { reach } = holder;
    if (reach === undefined) {
        throw new TypeError('the space was handed no reach');
    }
    return { buffers, dev, reach, run };
}

async function delivered(reach: Reach): Promise<string> {
    try {
        const value = await reach.deliver(background(), 'dev', 'token');
        return decoder.decode(value.reveal());
    } catch (error) {
        return (error instanceof Error ? error.message : String(error)).split(':')[0] ?? '';
    }
}

describe('vaulted', () => {
    test('a value typed in the hidden field reaches the one machine it was granted to, and no answer or row says it', async () => {
        // Given - the engine of a Mac whose owner types a value
        const { buffers, dev, reach, run } = await engine(
            async () => await Promise.resolve({ value: Buffer.from(typed) }),
        );

        // When - it is planned, added, granted and listed, then dev is made again under its id
        const said = [
            await run('vault', 'add', 'token', '--plan'),
            await run('vault', 'add', 'token'),
            await run('vault', 'grant', 'token', '--to', 'dev'),
            await run('vault', 'list'),
        ];
        const first = await delivered(reach);
        dev.creation = 'dev@20261201T000000Z';
        const second = await delivered(reach);
        said.push(await run('vault', 'list'));
        const rows = await reach.shelf.all(background());

        // Then - the first dev alone was delivered it, the field was shown once, and its bytes were overwritten
        expect(said.map(([exit]) => exit)).toStrictEqual([0, 0, 0, 0, 0]);
        expect([first === typed, second]).toStrictEqual([true, 'vault.not-granted']);
        expect(buffers.map((bytes) => bytes.some(Boolean))).toStrictEqual([false]);
        expect(said.slice(3).map(([, out]) => out.includes('"granted":["dev"]'))).toStrictEqual([
            true,
            false,
        ]);
        const surfaces = JSON.stringify([said, rows.map((row) => decoder.decode(row.document))]);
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
});
