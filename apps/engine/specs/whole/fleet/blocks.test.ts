import { readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

import { endedWithin, unmade } from '../__setup__/homes.ts';
import { openedOver, started } from './__setup__/fleet.ts';
import { publicKey, realHome } from './__setup__/homed.ts';
import { asked, done, refusal } from './__setup__/repairs.ts';

afterAll(async () => {
    await unmade();
});

const file = '.ssh/authorized_keys';
const key = 'authorized-key';
const [one, two] = [publicKey(1), publicKey(2)];
const block = /# >>> spwn setting authorized-key >>>[\s\S]*<<<\n/u;

describe('blocks', () => {
    // invariant: a block its owner edited or took out is never written over, and each way out its refusal says works.
    test.each([
        [
            'edited, to be kept',
            'settings.owners-block',
            (text: string) => text.replace('owner@mac', 'his@mac'),
            undefined,
        ],
        [
            'edited, to be given back',
            'settings.owners-block',
            (text: string) => text.replace('owner@mac', 'his@mac'),
            (text: string) => text.replace(block, ''),
        ],
        [
            'taken out',
            'settings.deleted-block',
            (text: string) => text.replace(block, ''),
            (text: string) => text,
        ],
    ] as const)(
        'a block of a setting %s is refused by its code, and its repair works',
        async (_does, code, his, given) => {
            // Given - a machine whose key Spwn wrote, then changed by its owner
            const { engine, place } = await openedOver('linux');
            const at = join(realHome(place), file);
            await started(place);
            const set = (value: string) =>
                asked(place, 'settings', 'set', key, value, '--on', 'dev', '--yes');
            const wrote = set(one);
            const edited = his(readFileSync(at, 'utf8'));
            writeFileSync(at, edited);

            // When - it is set again, then the refusal's repair is followed to its end
            const refused = set(two);
            const left = readFileSync(at, 'utf8');
            const unset = asked(place, 'settings', 'unset', key, '--on', 'dev', '--yes');
            const kept = readFileSync(at, 'utf8');
            const again: (readonly [number, string, string])[] = [];
            if (given !== undefined) {
                writeFileSync(at, given(kept));
                again.push(refusal(set(two)));
            }
            const last = readFileSync(at, 'utf8');
            await engine.stdin.end();
            const ended = await endedWithin(engine);

            // Then - nothing of the owner's was written over, the setting is let go, and one given back is written
            expect([refusal(wrote), refusal(refused), refusal(unset), ended]).toStrictEqual([
                done,
                [2, code, ''],
                done,
                0,
            ]);
            expect([left, kept]).toStrictEqual([edited, edited]);
            expect([again, last.includes(two)]).toStrictEqual(
                given === undefined ? [[], false] : [[done], true],
            );
        },
        120_000,
    );

    test('a block of a setting whose marker was deleted is refused by its code, and the marker put back lets it be set', async () => {
        // Given - a machine whose key Spwn wrote, the last marker of its block deleted since
        const { engine, place } = await openedOver('linux');
        const at = join(realHome(place), file);
        await started(place);
        const ask = (...words: readonly string[]) =>
            refusal(asked(place, 'settings', ...words, '--on', 'dev', '--yes'));
        const wrote = ask('set', key, one);
        const whole = readFileSync(at, 'utf8');
        const cut = whole.replace(/^# <<< spwn .*\n/mu, '');
        writeFileSync(at, cut);

        // When - it is set and unset, then its marker is put back and it is set again
        const refused = [ask('set', key, two), ask('unset', key)];
        const left = readFileSync(at, 'utf8');
        writeFileSync(at, whole);
        const again = ask('set', key, two);
        const last = readFileSync(at, 'utf8');
        await engine.stdin.end();
        const ended = await endedWithin(engine);

        // Then - both are refused with nothing written, and the mended block takes the key
        expect(cut).not.toBe(whole);
        expect([wrote, ...refused, again, ended]).toStrictEqual([
            done,
            [2, 'settings.damaged-block', ''],
            [2, 'settings.damaged-block', ''],
            done,
            0,
        ]);
        expect([left, last.includes(two)]).toStrictEqual([cut, true]);
    }, 120_000);
});
