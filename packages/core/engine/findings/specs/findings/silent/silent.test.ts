import { steppingOn } from '../../../../../kernel/call/stepping.ts';
import { background } from '../../../../../kernel/confirmation/context.ts';
import { inProcess } from '../../../../../kernel/record/process.ts';
import { firstNeed, fleet, id, invoke } from '../../../__tests__/findings/mac.ts';
import type { Given } from '../../../composition.ts';

// invariant: a need is found by reading every machine, so an act that settles one never keeps the engine from the others
// while a silent guest is read, and never writes while they have it.
describe('silent', () => {
    test.each([
        ['needs.clear', ['read lent', 'write held']],
        ['needs.fix', ['read lent']],
    ])('%s lends the turn of its act while machines are read', async (name, want) => {
        // Given - a need of a machine, and an act that says whether its turn is lent
        let away = false;
        const heard = new Set<string>();
        const says = (what: string): void => {
            heard.add(`${what} ${away ? 'lent' : 'held'}`);
        };
        const shelf = inProcess();
        const put = shelf.put.bind(shelf);
        shelf.put = async (...row) => {
            says('write');
            await put(...row);
        };
        const given: Given = {
            checks: [
                {
                    name: 'disk',
                    read: async () => {
                        says('read');
                        return await Promise.resolve([
                            { repair: 'free space', says: 'it is full' },
                        ]);
                    },
                },
            ],
            machines: fleet('dev'),
            shelf: () => shelf,
        };
        const found = await firstNeed(given);
        heard.clear();
        const acting = steppingOn(background(), async (part) => {
            away = true;
            try {
                return await part();
            } finally {
                away = false;
            }
        });

        // When - it is settled by its id
        await invoke(given, name, id(found), acting);

        // Then - the machine was read on loan, and what is kept was written with the turn back
        expect([...heard]).toStrictEqual(want);
    });
});
