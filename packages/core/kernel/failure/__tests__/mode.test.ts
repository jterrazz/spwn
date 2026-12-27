import { baked, channels } from '../../program/channels.ts';
import { failed, refused } from '../failure.ts';
import { Mode, restingOf } from '../mode.ts';
import { Restated } from '../restated.ts';
import { Unread } from '../unread.ts';

const program = channels[baked].leaf;

const follows = new Mode({
    code: 'specimen.follows',
    repair: 'run `spwn machinefile follow <file>`',
    type: refused,
    when: 'nothing ran: read `spwn machinefile plan` first',
});

describe('mode', () => {
    test('a command a refusal shows is the program that is running, and works when copied', () => {
        // Given - a refusal declared once, restated for another case, and given back as unread
        const restated = new Restated(follows, {
            repair: 'run `spwn machinefile update` again',
        });

        // Then - each says the program that runs, and keeps what was declared as it was written
        expect([follows.repair, follows.when, restated.repair, restated.when]).toStrictEqual([
            `run \`${program} machinefile follow <file>\``,
            `nothing ran: read \`${program} machinefile plan\` first`,
            `run \`${program} machinefile update\` again`,
            `nothing ran: read \`${program} machinefile plan\` first`,
        ]);
        expect([restated.declared, new Unread(restated).declared.repair]).toStrictEqual([
            {
                repair: 'run `spwn machinefile update` again',
                when: 'nothing ran: read `spwn machinefile plan` first',
            },
            'run `spwn machinefile update` again',
        ]);
    });

    test('a refusal said in other words still says what the machine was', () => {
        // Given - a refusal of a machine that was stopped
        const stopped = new Mode({
            code: 'specimen.stopped',
            repair: 'start it',
            resting: 'stopped',
            type: refused,
            when: 'it is stopped',
        });

        // Then - restated or copied, it says so
        expect([
            new Restated(stopped, { when: 'it sleeps' }).resting,
            new Mode(stopped).resting,
        ]).toStrictEqual(['stopped', 'stopped']);
    });

    test('a failure says what the machine was, however many reasons are around it', () => {
        // Given - a refusal of a stopped machine, wrapped by a call, then by an error of JavaScript
        const words = { repair: 'look', when: 'it ran nothing' };
        const off = new Mode({
            ...words,
            code: 'specimen.off',
            resting: 'stopped',
            type: refused,
        });
        const unread = new Mode({ ...words, code: 'specimen.unread', type: failed });
        const wrapped = new Error('asked', { cause: unread.because('dev', off.of('dev')) });

        // Then - it is stopped at any depth, and nothing is said of one that failed for another reason
        expect(
            [off.of('dev'), wrapped, unread.because('dev', new Error('timed out')), 'dev'].map(
                restingOf,
            ),
        ).toStrictEqual(['stopped', 'stopped', undefined, undefined]);
    });

    test('a refusal made of another keeps its words, a name given to it included', () => {
        // Given - a refusal whose repair was given a name after its declared words were filled
        class Named extends Mode {
            override readonly repair: string;

            constructor(name: string) {
                super(follows);
                this.repair = `ask ${name} again`;
            }
        }

        // Then - it is said whole, wherever it is carried
        expect(new Mode(new Named('spwn mini')).repair).toBe('ask spwn mini again');
    });
});
