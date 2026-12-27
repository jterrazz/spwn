import { newest, spanned } from '../../../internal/application/samples.ts';

const now = Date.parse('2026-03-01T00:30:00Z');
const hour = 3600;

// value: a sample as the memory keeps it, so many minutes before the newest.
function keptAt(minutes: number): string {
    const at = new Date(now - minutes * 60_000).toISOString().replace('.000', '');
    return `{"at":"${at}","busy":1}`;
}

describe('chosen', () => {
    test('a span reads its own samples alone, over the end of a day and of a month', () => {
        // Given - a day of samples, one a minute, the newest last
        const day = Array.from({ length: 1440 }, (_, index) => keptAt(1439 - index));

        // When - an hour of it is asked
        const chosen = spanned(hour)(day);

        // Then - the sixty younger than an hour are read, and none of the others
        expect(chosen).toStrictEqual(day.slice(-60));
    });

    test('the last three are read however old they are, for the verdict is taken on them', () => {
        // Given - three samples hours apart
        const kept = [keptAt(900), keptAt(600), keptAt(300), keptAt(0)];

        // When - six minutes are asked
        const chosen = spanned(360)(kept);

        // Then - the last three are there, the older one is not
        expect(chosen).toStrictEqual(kept.slice(1));
    });

    test('a moment written another way is placed by what it says, and one that reads as none is chosen', () => {
        // Given - offsets, a fraction and a day at the end of a month, then moments that are none
        const inside = [
            '{"at":"2026-03-01T02:10:00+02:00"}',
            '{"at":"2026-02-28T23:45:00.5Z"}',
            '{"at":"2026-02-30T00:00:00Z"}',
            '{"at":"2026-13-01T00:00:00Z"}',
            '{"busy":1}',
            'torn',
        ];
        const outside = [
            '{"at":"2026-03-01T00:10:00+02:00"}',
            '{"at":"2026-01-31T00:00:00Z"}',
            '{"at":"2026-02-28T23:30:00Z"}',
        ];
        const last = [keptAt(2), keptAt(1), keptAt(0)];

        // When - an hour is asked
        const chosen = spanned(hour)([...outside, ...inside, ...last]);

        // Then - the ones of the hour and the unreadable ones are read, which says what is wrong with them
        expect(chosen).toStrictEqual([...inside, ...last]);
    });

    test('the newest are the last, or all when there are fewer', () => {
        // Given - two samples
        const kept = [keptAt(1), keptAt(0)];

        // When - one is asked, then three
        const [one, three] = [newest(1)(kept), newest(3)(kept)];

        // Then - the last alone, then both
        expect([one, three]).toStrictEqual([kept.slice(1), kept]);
    });
});
