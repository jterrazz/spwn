import { background } from '../../../../../kernel/confirmation/context.ts';
import { cleaned, copying } from '../../../__tests__/machine/copying.ts';
import { code } from '../../../__tests__/machine/owned.ts';
import { homeOf } from '../../../internal/infrastructure/own/homed.ts';

const linux = `Filesystem     1024-blocks      Used Available Capacity Mounted on
/dev/nvme0n1p2   244506940 134029012  97984800      58% /
`;
const mac = `Filesystem   1024-blocks      Used Available Capacity  Mounted on
/dev/disk3s5   971350180 912345678     1536   100%    /Volumes/My 50% disk
`;

// value: a home that fails to open.
async function locked(): Promise<never> {
    return await Promise.reject(new Error('it is locked'));
}

afterAll(cleaned);

// invariant: the room of a home is what `df` says is free there, and a disk that says none refuses nothing by itself.
describe('homed', () => {
    test('the room of a folder is read off what df prints, and is unknown when it says none', async () => {
        // Given - a home over a df that prints each system's columns, nothing, a failure, or does not run
        const { files } = await copying('real');
        const asked: (readonly string[])[] = [];
        const answers = [
            { errors: '', exit: 0, output: linux },
            { errors: '', exit: 0, output: mac },
            { errors: '', exit: 0, output: '' },
            { errors: 'no such file', exit: 1, output: mac },
        ];
        const homed = async () =>
            await Promise.resolve({ account: '', files, path: '/home/someone' });
        const run = async (
            _context: unknown,
            { args = [] }: { readonly args?: readonly string[] },
        ) => {
            asked.push(args);
            const said = answers.shift();
            return said === undefined
                ? await Promise.reject(new Error('it did not run'))
                : await Promise.resolve(said);
        };

        // When - the room of a folder is asked of each
        const home = await homeOf({ homed, programs: { run } })(background());
        const said: (number | undefined)[] = [];
        for (let time = 0; time < 5; time += 1) {
            said.push(await home.room?.(background(), '/home/someone/My disk'));
        }

        // Then - the two that say it are read in bytes, the folder one word of what df is asked
        expect(said).toStrictEqual([
            97_984_800 * 1024,
            1536 * 1024,
            undefined,
            undefined,
            undefined,
        ]);
        expect(asked[0]).toStrictEqual(['-Pk', '/home/someone/My disk']);
    });

    test('a home that could not be opened shares nothing', async () => {
        // Given - a home nothing opened, and one that failed to
        const programs = {
            run: async () => await Promise.resolve({ errors: '', exit: 0, output: '' }),
        };

        // When - each is asked for
        const said = [
            await code(homeOf({ programs })(background())),
            await code(homeOf({ homed: locked, programs })(background())),
        ];

        // Then - both are the same refusal
        expect(said).toStrictEqual(['machine.bad-mount', 'machine.bad-mount']);
    });
});
