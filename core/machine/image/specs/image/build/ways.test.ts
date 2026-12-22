import { background } from '../../../../../kernel/confirmation/context.ts';
import type { Way } from '../../../contract/documents.ts';
import { base, devFile, devGuest, older, pinned, plantAt } from '../__setup__/images.ts';
import { fetchedAt, held, names } from './__setup__/replaced.ts';

const context = background();

// value: the command a sentence says first, as its verb and what it names.
function saidIn(repair: string | undefined): readonly [string, string] {
    const { of = '', verb = '' } =
        /`spwn images (?<verb>\w+) (?<of>[^\s`]+)/u.exec(repair ?? '')?.groups ?? {};
    return [verb, of];
}

// value: the command the field of a row asks.
function askedBy(way: undefined | Way): readonly [string, string] {
    if (way?.act === 'delete') {
        return ['delete', way.image];
    }
    return way?.machinefile === undefined
        ? ['update', way?.image ?? '']
        : ['build', way.machinefile];
}

async function rowOf(on: Awaited<ReturnType<typeof held>>, name: string) {
    const { images: rows } = await on.images.list(context, {});
    return rows.find((one) => one.name === name);
}

// invariant: what can repair a row is served as a field too, and its sentence is written from that field, so a face
// that acts on one never does what the other does not say.
describe('ways', () => {
    test.each(names)('each way out of an update of %s is the one its sentence says', async (name) => {
        // Given - a whole copy, one whose image is gone, one that failed and stays, one that
        // is another guest, and one no identity was kept of
        const next = `next-${name}`;
        const recipe = name === 'dev' ? { machinefile: devFile } : {};
        const [whole, gone, failed, other, unkept] = await Promise.all(
            [fetchedAt, fetchedAt, '', fetchedAt, fetchedAt].map(async (fetched, at) => {
                const on = await held(name);
                await on.technology.fetch(context, next, pinned);
                const copy = await on.technology.identity(context, next);
                const kept = at === 4 ? {} : { guest: at === 3 ? 'another' : copy };
                plantAt(on.shelf, next, { fetched, ...kept, name, source: pinned, ...recipe });
                return on;
            }),
        );
        await gone?.technology.delete(context, name);
        const cases = [
            [whole, next],
            [gone, name],
            [failed, next],
            [other, next],
            [unkept, next],
        ] as const;

        // When - each is listed
        const rows = await Promise.all(
            cases.map(async ([on, row]) => (on ? await rowOf(on, row) : undefined)),
        );

        // Then - the field names the act and what it is about, and the sentence the same command
        expect(rows.map((row) => row?.way)).toStrictEqual([
            { act: 'finish', image: name, ...recipe },
            { act: 'finish', image: name, ...recipe },
            { act: 'again', image: name, ...recipe },
            undefined,
            { act: 'delete', image: next },
        ]);
        const acts = rows.filter((row) => row?.way !== undefined);
        expect(acts.map((row) => saidIn(row?.repair))).toStrictEqual(
            acts.map((row) => askedBy(row?.way)),
        );
        expect(rows[3]?.repair?.startsWith(`The guest ${next} is not one Spwn made.`)).toBe(true);
        expect(rows.map((row) => row?.unproved)).toStrictEqual([
            undefined,
            undefined,
            undefined,
            undefined,
            'unkept',
        ]);
    });

    test('a build guest nothing proves is deleted by its own name, and a sound image has no way', async () => {
        // Given - dev whole, and a build guest nothing proves
        const on = await held('dev');
        await on.technology.fetch(context, devGuest, older);
        on.built.made.set(devGuest, base);

        // When - the images are listed
        const [bench, dev] = [await rowOf(on, devGuest), await rowOf(on, 'dev')];

        // Then - only the guest has a way out, and both say it
        expect([bench?.way, saidIn(bench?.repair), dev?.way, dev?.repair]).toStrictEqual([
            { act: 'delete', image: devGuest },
            ['delete', devGuest],
            undefined,
            undefined,
        ]);
    });
});
