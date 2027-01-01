import { describe, expect, test } from 'vitest';

import { actsOf } from '../../watched.ts';
import { engineFleet } from '../fleet.ts';
import { foldersOf, unheardOf } from '../folders.ts';
import { clock, heard, holding, last, line, valueOf } from './bench.ts';
import { told } from './told.ts';

const file = (name: string) => ({ name, summary: `What ${name} makes.` });

describe('folders', () => {
    test('the folders of the person come with their Machinefiles alone, their own first', () => {
        // Given - what ships, two opened folders out of order, their own, and a shared address
        const { engine, fleet } = told();
        const reads = heard(fleet.folders);
        const sources = [
            { kinds: [{ files: [file('@spwn/developer')], kind: 'machinefile' }], source: 'spwn' },
            {
                kinds: [
                    { files: [{ ...file('@work/ci'), title: ' CI ' }], kind: 'machinefile' },
                    { files: [file('@work/tools')], kind: 'pack' },
                ],
                path: '/Users/you/work',
                source: 'work',
            },
            { kinds: [], path: '/Users/you/lab', source: 'lab' },
            { kinds: [], path: '/Users/you/.spwn/library', source: 'yours' },
            { kinds: [], source: 'team', unread: 'library.unreadable: team' },
        ];

        // When - the engine answers
        engine.of('library.list')[0]?.tell(line({ answer: { sources } }));

        // Then - no shipped file, no pack, and the address nothing was read at is left to the shared sources
        expect(valueOf(last(reads))).toStrictEqual([
            { faults: [], files: [], name: 'yours', own: true, path: '/Users/you/.spwn/library' },
            { faults: [], files: [], name: 'lab', own: false, path: '/Users/you/lab' },
            {
                faults: [],
                files: [
                    {
                        faults: [],
                        id: '@work/ci',
                        name: 'ci',
                        sentence: 'What @work/ci makes.',
                        title: 'CI',
                    },
                ],
                name: 'work',
                own: false,
                path: '/Users/you/work',
            },
        ]);
    });

    test('a folder that is not read says why in a way the window has words for', () => {
        // Given - each sentence the engine says of a folder it could not read
        const said = [
            'library.unreadable: lab: /Users/you/lab is not there',
            'library.unreadable: lab: macOS does not let Spwn read /Users/you/lab',
            "library.unreadable: lab: EPERM: operation not permitted, scandir '/Users/you/lab'",
            'library.unreadable: lab: your own rights do not let you read /Users/you/lab',
            'library.folder-foreign: lab: /Users/you/lab now leads to /Volumes/lab',
            'library.folder-foreign: lab: /Users/you/lab belongs to another user',
            'library.unreadable: lab: EIO: i/o error',
            'library.unreadable: lab: /Users/you/lab.yaml is no folder',
            'library.unreadable: lab: /Users/you is the root of the disk or your home itself',
            'library.unreadable: lab: /Users/you/data holds the data of Spwn, or lies in it',
        ];

        // When - each is read
        const kinds = said.map((one) => unheardOf(one).kind);

        // Then - what is missing, what macOS keeps, what the rights keep, what moved or is not theirs, the rest, and what no record should hold
        expect(kinds).toStrictEqual([
            'missing',
            'macos',
            'macos',
            'rights',
            'moved',
            'another',
            'other',
            'file',
            'closed',
            'closed',
        ]);
        expect(
            foldersOf({ sources: [{ kinds: [], source: 'lab', unread: said[0] }] }),
        ).toStrictEqual([]);
    });

    test('closing a folder asks the engine with a yes, and nothing else', async () => {
        // Given - the folders on screen
        const engine = holding();
        const fleet = engineFleet({ acts: actsOf(), timer: clock(), transport: engine.transport });
        heard(fleet.folders);
        const source = { kinds: [], path: '/Users/you/lab', source: 'lab' };
        engine.of('library.list')[0]?.tell(line({ answer: { sources: [source] } }));

        // When - the owner closes one
        const ran = fleet.run({ inputs: { name: 'lab' }, name: 'sources.remove' }, { kind: 'yes' });
        await Promise.resolve();
        engine.of('sources.remove')[0]?.tell(line({ answer: {} }));

        // Then - one call on its name, said in words
        await expect(ran).resolves.toStrictEqual({ kind: 'done', said: 'Folder closed' });
        expect(engine.of('sources.remove').map(({ input }) => input)).toStrictEqual([
            { name: 'lab' },
        ]);
    });
});
