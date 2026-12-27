import {
    ask,
    batteryLow,
    errOutOfBounds,
    holds,
    judge,
    noBattery,
    read,
    term,
    unplugged,
} from '../awake.ts';
import type { Power } from '../awake.ts';

function refusal(act: () => unknown): unknown {
    try {
        act();
        return undefined;
    } catch (error) {
        return error;
    }
}

describe('awake', () => {
    test('testATermIsHoursAndMinutesFromOneMinuteToADayOrAnHour: a term is a length from 1 minute to 24 hours, or an hour', () => {
        // Given - lengths, an hour, and words that are neither
        const lengths = { '1h30m': 5400, '1m': 60, '24h': 86_400, '30m': 1800, '4h': 14_400 };
        const wrong = [
            '30s',
            '25h',
            '0m',
            'until 24:00',
            'until 18',
            'until 18:60',
            '18:00',
            '',
            '-1h',
            'h',
            '1.5h',
        ];

        // When - each is asked
        const asked = Object.keys(lengths).map((words) => [words, ask(words)]);
        const hour = ask('until 9:05');
        const refused = wrong.map((words) => refusal(() => ask(words)));

        // Then - each length is its seconds, the hour its hour and minute, and every other is out of bounds
        expect(asked).toStrictEqual(
            Object.entries(lengths).map(([words, seconds]) => [
                words,
                { hour: 0, minute: 0, seconds, until: false },
            ]),
        );
        expect(hour).toStrictEqual({ hour: 9, minute: 5, seconds: 0, until: true });
        expect(refused).toStrictEqual(wrong.map(() => errOutOfBounds));
    });

    test('testAnHourEndsAtItsNextComingOnTheMacsClock: later the same day, or the next once it has passed or is now', () => {
        // Given - the Mac's clock at 15:02:30
        const now = 15 * 3600 + 2 * 60 + 30;
        const hours = {
            'until 0:00': 8 * 3600 + 57 * 60 + 30,
            'until 15:00': 23 * 3600 + 57 * 60 + 30,
            'until 15:04': 90,
            'until 18:00': 2 * 3600 + 57 * 60 + 30,
        };

        // When - each hour is asked, then one thirty seconds away, and the hour that is now
        const terms = Object.keys(hours).map((words) => term(ask(words), now));
        const near = refusal(() => term(ask('until 15:03'), now));
        const whole = term(ask('until 15:03'), 15 * 3600 + 3 * 60);

        // Then - each ends at its next coming, the near one is out of bounds, and the one that is now is a day
        expect(terms).toStrictEqual(Object.values(hours));
        expect(near).toBe(errOutOfBounds);
        expect(whole).toBe(86_400);
    });

    test('testThePowerIsWhatThePowerManagerSaid: the source is the first line and the battery its own line', () => {
        // Given - what three Macs' power managers said, and what is no reading
        const said = {
            "Now drawing from 'AC Power'\n": { battery: false, onBattery: false, percent: 0 },
            "Now drawing from 'AC Power'\n -InternalBattery-0 (id=4653155)\t85%; charged; 0:00 remaining present: true\n":
                { battery: true, onBattery: false, percent: 85 },
            "Now drawing from 'Battery Power'\n -InternalBattery-0 (id=4653155)\t19%; discharging; (no estimate) present: true\n":
                { battery: true, onBattery: true, percent: 19 },
        };
        const unread = ['', 'pmset: command not found\n', "Now drawing from 'Battery Power'\n"];

        // When - each is read
        const powers = Object.keys(said).map((output) => read(output));
        const refused = unread.map((output) => refusal(() => read(output)) instanceof Error);

        // Then - each power is what was said, and every other is refused
        expect(powers).toStrictEqual(Object.values(said));
        expect(refused).toStrictEqual([true, true, true]);
    });

    test('testOneRuleRefusesAStartAndEndsAKeepAwake: no battery, unplugged without asking, and 20 % or less', () => {
        // Given - a desktop, a plugged laptop, an unplugged one, and one at 20 %
        const desktop: Power = { battery: false, onBattery: false, percent: 0 };
        const plugged: Power = { battery: true, onBattery: false, percent: 85 };
        const loose: Power = { battery: true, onBattery: true, percent: 60 };
        const low: Power = { battery: true, onBattery: true, percent: 20 };
        const cases: readonly (readonly [Power, boolean])[] = [
            [desktop, false],
            [desktop, true],
            [plugged, false],
            [loose, false],
            [loose, true],
            [low, true],
            [low, false],
        ];

        // When - each is judged
        const judged = cases.map(([power, battery]) => judge(power, battery));

        // Then - one rule says why it does not hold, or that it holds
        expect(judged).toStrictEqual([
            holds,
            noBattery,
            holds,
            unplugged,
            holds,
            batteryLow,
            unplugged,
        ]);
    });
});
