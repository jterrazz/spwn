import { describe, expect, test } from 'vitest';

import { actsOf } from '../../watched.ts';
import { engineFleet } from '../fleet.ts';
import { clock, FLEET, heard, holding, last, line, valueOf } from './bench.ts';
import { told } from './told.ts';

const SAYS = 'library.clone-moved: fleet';

describe('unlisted', () => {
    test('a tab whose source moved names it, never its code, and is read again once it is updated', async () => {
        // Given - an extension of a machine that uses a source whose clone moved
        const engine = holding();
        const fleet = engineFleet({ acts: actsOf(), timer: clock(), transport: engine.transport });
        heard(fleet.devices);
        engine.of('machines.list')[0]?.tell(line({ answer: FLEET }));
        const follow = fleet.standing?.('storage', 'm1');
        const reads = follow === undefined ? [] : heard(follow);
        const extensions = [{ name: 'storage', says: SAYS, state: 'unread' }];
        engine.of('extensions.state')[0]?.tell(line({ answer: { extensions, file: '' } }));

        // When - the source is updated
        const before = valueOf(last(reads));
        const call = { inputs: { name: 'fleet' }, name: 'sources.update' };
        const ran = fleet.run(call, { kind: 'yes' });
        await Promise.resolve();
        engine.of('sources.update')[0]?.tell(line({ answer: {} }));

        // Then - one update on nothing but the source, said in words, and the tab asked again
        expect(before).toStrictEqual({ moved: 'fleet', state: 'unread' });
        expect(engine.of('sources.update').map(({ input }) => input)).toStrictEqual([
            { name: 'fleet' },
        ]);
        await expect(ran).resolves.toStrictEqual({ kind: 'done', said: 'Updated fleet' });
        expect(engine.of('extensions.state')).toHaveLength(2);
    });

    test('the Library names each source it could not read, and whether its clone moved', () => {
        // Given - what ships, a source that moved, one that cannot be read, and a folder that cannot
        const { engine, fleet } = told();
        const reads = fleet.unlisted === undefined ? [] : heard(fleet.unlisted);
        const sources = [
            { kinds: [], source: 'spwn' },
            { kinds: [], source: 'fleet', unread: SAYS },
            { kinds: [], source: 'team', unread: 'library.unreadable: team' },
            { kinds: [], path: '/Users/you/lab', source: 'lab', unread: 'library.unreadable: lab' },
        ];
        engine.of('library.list')[0]?.tell(line({ answer: { sources } }));

        // Then - the shared two alone: the folder says so itself
        expect(valueOf(last(reads))).toStrictEqual([
            { moved: true, name: 'fleet' },
            { moved: false, name: 'team' },
        ]);
    });
});
