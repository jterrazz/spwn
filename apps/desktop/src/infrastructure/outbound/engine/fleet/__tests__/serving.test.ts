import { describe, expect, test } from 'vitest';

import { isUnserved } from '../../../../../application/fleet/read.ts';
import { heard, last, line, valueOf } from './bench.ts';
import { told } from './told.ts';

function hourly(at: string): string {
    const date = new Date(at);
    return [date.getHours(), date.getMinutes()]
        .map((one) => String(one).padStart(2, '0'))
        .join(':');
}

describe('serving', () => {
    test.each([
        [
            { kept: 'kept', next: '', runs: true, why: '' },
            'Spwn starts it again when it stops by itself.',
        ],
        [
            {
                kept: 'kept',
                next: '2026-12-13T12:05:00Z',
                runs: false,
                why: 'its last start failed',
            },
            `Its last start failed. Next try at ${hourly('2026-12-13T12:05:00Z')}.`,
        ],
        [
            { kept: 'kept', next: '', runs: false, why: 'this Mac is on its battery' },
            'This Mac is on its battery. Spwn looks again every minute.',
        ],
        [
            {
                kept: 'kept',
                next: '',
                runs: false,
                why: 'It is stopped. Spwn starts it within a minute.',
            },
            'It is stopped. Spwn starts it within a minute.',
        ],
        [
            { kept: 'unapproved', next: '', runs: true, why: '' },
            'Not kept running until you approve it.',
        ],
        [
            { kept: 'stopped', next: '', runs: false, why: '' },
            'You stopped it, so Spwn leaves it stopped until you start it.',
        ],
        [
            { kept: 'stopped', next: '', runs: true, why: '' },
            'It still runs, and Spwn will not start it again once it stops.',
        ],
    ])('servers.list says how a server is kept running: %o', (said, sentence) => {
        // Given - an engine that knows domekitchen-linux
        const { engine, fleet } = told();

        // When - it answers a server kept so
        const read = heard(fleet.servers('m1'));
        const server = { check: '', health: 'unset', machine: 'm1', server: true, up: false };
        engine.of('servers.list')[0]?.tell(line({ answer: { servers: [{ ...server, ...said }] } }));

        // Then - the page says it in one sentence
        const serving = valueOf(last(read));
        expect(isUnserved(serving) || isUnserved(serving.keeps) || serving.keeps.says).toBe(
            sentence,
        );
        // Then - only one that waits for a yes says so, for the page to ask it
        expect(!isUnserved(serving) && !isUnserved(serving.keeps) && serving.keeps.waits).toBe(
            said.kept === 'unapproved' ? true : undefined,
        );
        // Then - and only one that was given a yes offers to take it back, beside whether it ran
        expect(!isUnserved(serving) && !isUnserved(serving.keeps) && serving.keeps.given).toBe(
            said.kept === 'unapproved' ? undefined : true,
        );
        expect(!isUnserved(serving) && serving.runs).toBe(said.runs);
    });
});
