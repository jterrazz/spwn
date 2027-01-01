import { linkSync, readdirSync } from 'node:fs';
import { join } from 'node:path';

import {
    answers,
    endedWithin,
    opened,
    placed,
    served,
    soon,
    told,
    unmade,
} from '../__setup__/homes.ts';
import { call } from '../__setup__/life.ts';

afterAll(async () => {
    await unmade();
});

const silent =
    'Spwn Next on the Mac does not answer\n  repair: open Spwn Next there, or restart this machine\n';
const status = '{"call":"engine.status","input":{}}';

// value: the number of the process that a status names.
const pidIn = (said: string): number => Number(/"pid":(?<pid>\d+)/u.exec(said)?.groups?.pid);

describe('guest', () => {
    test('in a guest with a Spwn of its own, `spwn` asks the Mac, and that Spwn keeps answering beside the door', async () => {
        // Given - two engines, and the socket of the one of the Mac in the folder where the other keeps its library
        const [guest, far] = [placed(), placed()];
        const [own, mac] = [opened(guest.home), opened(far.home)];
        const ready = [await served(guest.home), await served(far.home)];
        const folder = join(guest.state, 'door');
        linkSync(far.socket, join(folder, 'engine.sock'));

        // When - a command is typed in the guest, then its own engine ends, is opened again and is asked as its app does
        const typed = told(guest.home, ['status', '--json']);
        await own.stdin.end();
        const ended = await endedWithin(own);
        const renewed = opened(guest.home);
        const again = await soon(async () => await answers(guest.socket));
        const app = await call(guest, status);
        const left = readdirSync(folder);

        // When - the Mac goes, its socket left
        await mac.stdin.end();
        const gone = await endedWithin(mac);
        const lost = told(guest.home, ['machines', 'list']);
        const still = await call(guest, status);
        await renewed.stdin.end();
        const closed = await endedWithin(renewed);

        // Then - the command reached the Mac, and with the Mac gone it says so, whatever runs in the guest
        expect([...ready, again]).toStrictEqual([true, true, true]);
        expect(pidIn(typed.stdout)).toBe(mac.pid);
        expect([lost.exit, lost.stdout, lost.stderr]).toStrictEqual([3, '', silent]);

        // Then - the guest's own engine opened over the door, left its socket there, and answered its app all along
        expect([left, ended, gone, closed]).toStrictEqual([['engine.sock'], 0, 0, 0]);
        expect([app, still].map(pidIn)).toStrictEqual([renewed.pid, renewed.pid]);
    }, 60_000);
});
