import { describe, expect, test } from 'vitest';

import { servedOf } from '../../../../../application/fleet/read.ts';
import { DEADLINE } from '../../deadline.ts';
import { reachingOf } from '../reached.ts';
import { ABSENT, clock, heard, last, line, lined, valueOf } from './bench.ts';
import { told } from './told.ts';

function linked() {
    const { engine, fleet, timer } = told();
    const reads = heard(fleet.devices);
    engine
        .of('devices.list')
        .at(-1)
        ?.tell(line({ answer: { devices: [], linked: [{ name: 'studio' }] } }));
    const answer = (value: object) => {
        engine
            .of('devices.reach')
            .at(-1)
            ?.tell(line({ answer: { device: 'studio', ...value } }));
    };
    const seen = () => {
        const mac = valueOf(last(reads)).find((one) => one.linked === true);
        return {
            lastSeen: servedOf(mac?.lastSeen ?? 0),
            reach: servedOf(mac?.reach ?? 'away'),
            version: servedOf(mac?.version ?? ''),
        };
    };
    return { answer, asked: () => engine.of('devices.reach').length, engine, fleet, seen, timer };
}

const NOTHING = { lastSeen: undefined, reach: undefined, version: undefined };

describe('reached', () => {
    test('is never dialled until a page about it opens, however long the window stays open', () => {
        // Given - a Mac this one is linked with, listed
        const { asked, seen, timer } = linked();

        // When - an hour passes
        timer.pass(3_600_000);

        // Then - no question was sent, and nothing is said of it
        expect(asked()).toBe(0);
        expect(seen()).toStrictEqual(NOTHING);
    });

    test('that answers is on, with the version it runs', () => {
        // Given - a page about it that opened
        const { answer, asked, fleet, seen, timer } = linked();
        fleet.look?.(['studio']);

        // When - it answers
        answer({ answers: true, build: '0.11.0' });

        // Then - it is said on, seen now, at its version
        expect(asked()).toBe(1);
        expect(seen()).toStrictEqual({
            lastSeen: timer.now?.().getTime(),
            reach: 'ok',
            version: '0.11.0',
        });
    });

    test('that stopped answering is away since the last time it did', () => {
        // Given - one that answered, and a page opened two minutes later
        const { answer, fleet, seen, timer } = linked();
        fleet.look?.(['studio']);
        answer({ answers: true, build: '0.11.0' });
        const { lastSeen } = seen();
        timer.pass(120_000);
        fleet.look?.(['studio']);

        // When - it does not answer
        answer({ answers: false });

        // Then - away, with the instant of its last answer
        expect(seen()).toStrictEqual({ lastSeen, reach: 'away', version: undefined });
    });

    test('that never answered is away with no date', () => {
        // Given - a page about it that opened
        const { answer, fleet, seen } = linked();
        fleet.look?.(['studio']);

        // When - it does not answer
        answer({ answers: false });

        // Then - no date is made up
        expect(seen()).toStrictEqual({ ...NOTHING, reach: 'away' });
    });

    test('is asked once at a time, and its answer stands for a minute', () => {
        // Given - two pages about it that open before it answers
        const { answer, asked, fleet, timer } = linked();
        fleet.look?.(['studio']);
        fleet.look?.(['studio']);
        expect(asked()).toBe(1);
        answer({ answers: true });

        // When - a page opens after half a minute, then after more than one
        timer.pass(30_000);
        fleet.look?.(['studio']);
        const soon = asked();
        timer.pass(31_000);
        fleet.look?.(['studio']);

        // Then - only the second asked again
        expect([soon, asked()]).toStrictEqual([1, 2]);
    });

    test('that answered at once is asked again a minute later', () => {
        // Given - a Mac whose answer comes before its question is over
        const timer = clock();
        const answers = [true, false];
        const reaching = reachingOf({
            timer,
            transport: lined((_call, _input, tell) => {
                tell(line({ answer: { answers: answers.shift() } }));
                return () => undefined;
            }),
        });
        reaching.look(['studio']);
        const seen = timer.now?.().getTime();

        // When - a page opens after more than a minute
        timer.pass(61_000);
        reaching.look(['studio']);

        // Then - it is away since that first answer
        expect(reaching.met.get('studio')).toStrictEqual({ reach: 'away', seen });
    });

    test('a person tries again is said as it answered, with no second dial', async () => {
        // Given - one that did not answer when its page opened, more than a minute ago
        const { answer, asked, engine, fleet, seen, timer } = linked();
        fleet.look?.(['studio']);
        answer({ answers: false });
        timer.pass(61_000);

        // When - its person asks it, and it answers
        const ran = fleet.run(
            { inputs: { device: 'studio' }, name: 'devices.reach' },
            { kind: 'yes' },
        );
        engine
            .of('devices.reach')
            .at(-1)
            ?.tell(line({ answer: { answers: true } }));
        await ran;

        // Then - on and seen now, after the two questions alone
        expect(seen()).toMatchObject({ lastSeen: timer.now?.().getTime(), reach: 'ok' });
        expect(asked()).toBe(2);
    });

    test('whose question gets no answer is let go and stays unknown', () => {
        // Given - a question nobody answers, and an engine that is gone for another
        const silent = linked();
        const gone = linked();
        silent.fleet.look?.(['studio']);
        gone.fleet.look?.(['studio']);

        // When - the limit passes, and the engine is said gone
        silent.timer.pass(DEADLINE);
        gone.engine.of('devices.reach')[0]?.tell(ABSENT);

        // Then - hung up, and neither on nor away
        expect(silent.engine.of('devices.reach')[0]?.hung()).toBe(true);
        expect([silent.seen(), gone.seen()]).toStrictEqual([NOTHING, NOTHING]);

        // Then - and a page that opens later asks it again
        silent.timer.pass(61_000);
        silent.fleet.look?.(['studio']);
        expect(silent.asked()).toBe(2);
    });
});
