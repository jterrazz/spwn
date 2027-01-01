import { ask, Router } from '../../../../../kernel/call/call.ts';
import { given, typed } from '../../../../../kernel/confirmation/confirmation.ts';
import { background } from '../../../../../kernel/confirmation/context.ts';
import { held } from '../../../../../kernel/failure/failure.ts';
import { inProcess } from '../../../../../kernel/record/process.ts';
import type { Process } from '../../../../../kernel/record/process.ts';
import { tartMissing, tartUntrusted } from '../../../../hypervisor/contract/modes.ts';
import { code, keep, made } from '../../../__tests__/machine/owned.ts';
import { own } from '../../../composition.ts';
import { list, read, remove } from '../../../contract/machines.ts';
import { hostFailed } from '../../../contract/modes.ts';

const context = background();
const note = 'its tart is missing: install Spwn again';

function fleet(shelf: Process, refused: Error) {
    const owned = own({
        clock: () => made,
        open: async () => await Promise.reject(refused),
        shelf,
        unplaced: (error) => (held(held(error)?.unwrap())?.mode === tartMissing ? note : undefined),
    });
    const router = new Router();
    router.list(...owned.calls);
    return {
        list: async () => await ask(context, router, list, {}),
        names: owned.names,
        remove: async (name: string) =>
            await ask(typed(given(context), name), router, remove, {
                name: 'dev',
                seen: '',
            }),
        show: async () => await ask(context, router, read, { name: 'dev' }),
    };
}

describe('unplaced', () => {
    test('with its tart gone, a host lists what its memory holds, each saying why it is unread, and none only when it holds none', async () => {
        // Given - an engine whose tart is gone, one memory empty and one holding two machines and a make not finished
        const gone = tartMissing.of('/data/tart');
        const empty = fleet(inProcess(), gone);
        const shelf = inProcess();
        keep(shelf, 'dev', 'linux', 'Dev');
        keep(shelf, 'half', 'unread');
        keep(shelf, 'lab', 'macos');
        const full = fleet(shelf, gone);

        // When - each is listed, and its machines named to the parts that beat them
        const answers = [await empty.list(), await full.list()];
        const names = await full.names(context);

        // Then - no machine is dropped, each says why, and no part is sent to one it cannot reach
        expect(answers).toStrictEqual([
            { machines: [] },
            {
                machines: [
                    { id: 'dev', name: 'Dev', note, state: 'unread' },
                    { id: 'half', name: 'half', note, state: 'not-made' },
                    { id: 'lab', name: 'lab', note, state: 'unread' },
                ],
            },
        ]);
        expect(names).toStrictEqual([]);
    });

    test('any other refusal of the list is said', async () => {
        // Given - an engine whose tart others may change, holding a machine
        const shelf = inProcess();
        keep(shelf, 'dev', 'linux');

        const untrusted = fleet(shelf, tartUntrusted.of('/data/tart'));

        // When - they are listed
        const said = await code(untrusted.list());

        // Then - the list is refused
        expect(said).toBe(hostFailed.code);
    });

    test('a machine listed unread is deleted by no word, though a window has no mark to send', async () => {
        // Given - an engine whose tart is gone, and dev listed unread, shown as Dev
        const shelf = inProcess();
        keep(shelf, 'dev', 'linux', 'Dev');
        const gone = fleet(shelf, tartMissing.of('/data/tart'));
        const listed = JSON.stringify(await gone.list());

        // When - its mark is asked, then it is deleted with no mark, by its name, its id and another word
        const said = [];
        for (const asked of [gone.show(), ...['Dev', 'dev', 'lab'].map(gone.remove)]) {
            said.push(await code(asked));
        }
        const kept = await gone.list();

        // Then - no mark was served, each act is refused on the host, and dev is still kept
        expect([listed.includes('"unread"'), listed.includes('seen')]).toStrictEqual([true, false]);
        expect(said).toStrictEqual(said.map(() => hostFailed.code));
        expect(kept).toMatchObject({ machines: [{ id: 'dev' }] });
    });
});
