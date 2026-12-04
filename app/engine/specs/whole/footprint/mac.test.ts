import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

import { asked } from '../../../__tests__/__setup__/ground.ts';
import {
    answers,
    endedWithin,
    homed,
    opened,
    pidOf,
    placed,
    soon,
    told,
    unmade,
} from '../__setup__/homes.ts';
import { inventory, listening, moved } from '../__setup__/kept.ts';
import {
    looking,
    lookingAtAMac,
    ofOneFolder,
    outcome,
    overviewOfEvery,
    readsOfAFolder,
    readsOnAMac,
    readsPinned,
    recorded,
    seeded,
    unfound,
} from './__setup__/footprint.ts';

afterAll(async () => {
    await unmade();
});

const macAlone = process.platform === 'darwin' ? describe : describe.skip;

describe('footprint of a Mac', () => {
    // invariant: built as a Mac, the engine of this tree, open beside what others keep in the home, writes in its own
    // four folders and nowhere else, and answers every page of This Mac. It is opened, asked every looking call of a
    // Mac, killed with no word, opened again and closed by the end of its stdin; This Mac answers each of its pages, and
    // `dev`, a machine the engine names only behind the marker, is none of its own. The engine finds every program of
    // This Mac in the system's folders alone, by argv and never through a PATH a proof could stand in for, so what it
    // runs there is held by the This Mac tests of the machine brick, not here.
    macAlone('on a Mac', () => {
        test('testTheEngineBuiltAsAMacWritesNothingOutsideItsFolderAndRunsOnlyReads: looked at as a Mac, the engine writes in its own folders alone and This Mac answers every page', async () => {
            // Given - a seeded home, another program's socket answering
            const place = placed(homed());
            seeded(place.home);
            const socket = join(place.home, '.local', 'state', 'other', 'engine.sock');
            const answering = listening(socket);
            const before = inventory(place.home);

            // When - opened, looked at as a Mac, killed with no word, opened again, asked, and closed
            const first = opened(place.home);
            const opening = await soon(async () => await answers(place.socket));
            const said = looking.map((call) => told(place.home, call).exit);
            const outcomes = [];
            for (const line of lookingAtAMac) {
                outcomes.push(outcome(await asked(place.socket, line)));
            }
            await asked(place.socket, overviewOfEvery);
            process.kill(pidOf(place), 'SIGKILL');
            await first.exited;
            const second = opened(place.home);
            const reopening = await soon(async () => await answers(place.socket));
            const again = told(place.home, ['status']).exit;
            await second.stdin.end();
            const ended = await endedWithin(second);
            const log = join(place.state, 'logs', 'engine.log');
            const logged = existsSync(log) ? readFileSync(log, 'utf8') : '';
            const moves = moved(before, inventory(place.home));
            answering.stop();

            // Then - This Mac answers its nine calls, dev is none, nothing moved outside its folders, no program unfound
            expect([
                opening,
                said,
                outcomes,
                reopening,
                again,
                ended,
                logged.includes(unfound),
                moves,
            ]).toStrictEqual([
                true,
                [0, 0, 0],
                [...Array.from({ length: 9 }, () => 'answer'), 'extension.no-machine'],
                true,
                0,
                0,
                false,
                [],
            ]);
        }, 60_000);
    });

    // invariant: the reads a Mac story allows grow only with their line: every read, and every read of a folder, is a
    // line of the pinned list with why it changes nothing, and every line is one of them; a run of `du` is of one
    // folder.
    test('testEveryReadOnAMacIsPinnedWithWhyItChangesNothing: each allowed read is a line of the pinned list with its why, each line is allowed, and du reads one folder', () => {
        // Given - the pinned list, and the reads the story allows
        const lines = readFileSync(readsPinned, 'utf8')
            .split('\n')
            .filter((line) => line !== '');
        const allowed = [
            ...readsOnAMac.map((read) => recorded(read)),
            ...readsOfAFolder.map((read) => `${recorded(read)} [<folder>]`),
        ];

        // When - each line is read as its words and its why, and the four lines of du are judged
        const pinned = lines.map((line) => line.split('\t'));
        const words = pinned.map(([said = '']) => said);
        const whyless = pinned.filter(([, why = '']) => why === '').map(([said = '']) => said);
        const folders = [
            'du [-skPx] [/Users/admin/.npm]',
            'du [-skPx] [/a] [/b]',
            'du [-skPx]',
            'du [-skPx] [/a] [-x]',
        ].map((line) => ofOneFolder(line, ['du', '-skPx']));

        // Then - the list is the allowed reads exactly, each with its why, and du reads one folder alone
        expect([
            whyless,
            allowed.filter((read) => !words.includes(read)),
            words.filter((read) => !allowed.includes(read)),
            folders,
        ]).toStrictEqual([[], [], [], [true, false, false, false]]);
    });
});
