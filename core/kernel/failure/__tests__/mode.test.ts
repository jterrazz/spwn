import { describe, expect, test } from 'bun:test';

import { baked, channels } from '../../program/channels.ts';
import { refused } from '../failure.ts';
import { Mode } from '../mode.ts';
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
});
