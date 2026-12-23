import { background } from '../../../../../kernel/confirmation/context.ts';
import type { Standing } from '../../../contract/documents.ts';
import { provedOn } from '../../../internal/application/proved.ts';
import type { Machine } from '../../../internal/domain/machine.ts';

// value: every word of a proof.
const words: readonly Standing[] = ['proved', 'unproved', 'unread', 'other'];
const lab: Machine = { id: 'lab', name: 'Lab', state: 'running' };

// value: what is answered for a name by a host that says this word of the proof of lab, and knows no other machine.
async function read(proof: Standing, name: string): Promise<boolean> {
    const host = {
        machines: async () => await Promise.resolve([lab]),
        proof: async () => await Promise.resolve({ proof }),
    };
    return await provedOn(host, background(), name);
}

describe('proved', () => {
    test('one word of a proof alone says a guest is the one Spwn made, and a machine that is not there has none', async () => {
        // Given - each word of a proof, then the machine's shown name, which is no id
        const said: string[] = [];
        for (const word of words) {
            said.push(...((await read(word, 'lab')) ? [word] : []));
        }
        const named = await read('proved', 'Lab');

        // Then - only the proof of the id serves
        expect([said, named]).toStrictEqual([['proved'], false]);
    });
});
