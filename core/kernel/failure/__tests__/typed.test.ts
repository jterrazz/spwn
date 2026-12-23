import { describe, expect, test } from 'bun:test';
import { failureOf } from '../../command/carried.ts';
import { program } from '../../program/channels.ts';
import { refused } from '../failure.ts';
import { Mode } from '../mode.ts';
import { Unread } from '../unread.ts';

const follows = new Mode({
    code: 'specimen.follows',
    repair: 'run `spwn machinefile follow <file>`',
    type: refused,
    when: 'nothing ran: read `spwn machinefile plan` first',
});

describe('typed', () => {
    test('a command a refusal shows is the program that is running, and works when copied', () => {
        // Given - a refusal declared once, restated for another case, and given back as unread
        const restated = follows.restated({ repair: 'run `spwn machinefile update` again' });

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

    test('a refusal another program said keeps the name that program gave itself', () => {
        // Given - a refusal that crossed from a program of another name
        const heard = failureOf({
            code: 'specimen.heard',
            repair: 'run `spwn doctor`',
            type: refused,
            when: 'said by `spwn engine status`',
        });

        // Then - its words are those it was given
        expect([heard.repair, heard.mode.repair, heard.mode.when]).toStrictEqual([
            'run `spwn doctor`',
            'run `spwn doctor`',
            'said by `spwn engine status`',
        ]);
    });
});
