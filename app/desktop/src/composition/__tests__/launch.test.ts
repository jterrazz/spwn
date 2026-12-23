import { describe, expect, test } from 'vitest';

import type { Shell } from '../../application/gateway/shell.ts';
import { working } from '../../application/gateway/work.ts';
import { lined } from '../../infrastructure/outbound/engine/fleet/__tests__/bench.ts';
import {
    colouring,
    guidedAt,
    keeping,
    keptOf,
    launched,
    openedAt,
    stepsOn,
    walking,
} from '../launch.ts';

describe('launch', () => {
    test('a release reads its fleet from the engine and reads no word of its launch', () => {
        // Given - the words a build of development would read
        const words = ['--source', 'fixture', '--variant', 'calm', '--page', 'machines'];

        // When - a release is launched with them
        const launch = launched('release', words);

        // Then - it reads the engine, opens where the shell kept it, and heard none of them
        expect(launch).toStrictEqual({ page: undefined, source: 'engine', variant: 'drawn' });
    });

    test('a build of development draws the fixture as drawn, unless its words ask for the engine, a variant or a page', () => {
        // Given - a build of development launched with no word, with each word, and with an unknown variant
        const plain = launched('dev', []);
        const worded = launched('dev', [
            '--source',
            'engine',
            '--variant',
            'unserved',
            '--page',
            'machine/mac-mini/overview',
        ]);

        // Then - no word asks for the fixture as drawn, and each word is read; an unknown variant asks for drawn
        expect(plain).toStrictEqual({ page: undefined, source: 'fixture', variant: 'drawn' });
        expect(worded).toStrictEqual({
            page: 'machine/mac-mini/overview',
            source: 'engine',
            variant: 'unserved',
        });
        expect(launched('dev', ['--variant', 'loud']).variant).toBe('drawn');
    });

    test('a launch opens on the page it asks for, else on the route the shell kept, else on none', () => {
        // Given - a shell that kept a route
        const held = keeping(undefined, '#/library');

        // Then - the page asked wins, the route kept comes next, and nothing kept opens the Command post
        expect(openedAt(launched('dev', ['--page', 'devices']), held)).toBe('#/devices');
        expect(openedAt(launched('release', []), held)).toBe('#/library');
        expect(openedAt(launched('release', []), undefined)).toBeUndefined();
    });

    test('what the shell kept is read for its route and its mark alone, and a text that is no such object is nothing', () => {
        // Given - a text kept with a stray key, one with words that are no route and no walk, and texts of no object
        const stray = '{"route":"#/devices","guide":"walked","page":"x"}';

        // Then - a route that is no address of the window and a mark that is no walk are not read
        expect(keptOf(stray)).toStrictEqual({
            guide: 'walked',
            route: '#/devices',
        });
        expect(keptOf('{"route":"devices","guide":"yes"}')).toStrictEqual({});
        expect(keptOf('not json')).toStrictEqual({});
        expect(keptOf('null')).toStrictEqual({});
    });

    test('the Guide is drawn at every launch until it is walked, whatever route the window kept meanwhile', () => {
        // Given - a window that kept a route, then the Guide walked, then another route
        const moved = keeping(undefined, '#/machines');
        const walked = walking(moved);
        const after = keeping(walked, '#/devices');

        // Then - the Guide is drawn before its walk and never after it, and the route never takes the mark's place
        expect(guidedAt(launched('release', []), undefined)).toBe(true);
        expect(guidedAt(launched('release', []), moved)).toBe(true);
        expect(guidedAt(launched('release', []), walked)).toBe(false);
        expect(guidedAt(launched('release', []), after)).toBe(false);
        expect(keptOf(after)).toStrictEqual({ guide: 'walked', route: '#/devices' });
    });

    test('the colour of each machine is kept beside the route and the mark, and none of them takes the place of another', () => {
        // Given - a window walked and moved, which gave two machines a colour, then moved again
        const moved = keeping(walking(undefined), '#/machines');
        const coloured = colouring(moved, { books: '--k1', dev: '--k2' });
        const after = keeping(walking(coloured), '#/devices');

        // Then - all three are read back, at once and after the next move, and colours that are no words are not
        expect(keptOf(coloured)).toStrictEqual({
            colours: { books: '--k1', dev: '--k2' },
            guide: 'walked',
            route: '#/machines',
        });
        expect(keptOf(after)).toStrictEqual({
            colours: { books: '--k1', dev: '--k2' },
            guide: 'walked',
            route: '#/devices',
        });
        expect(keptOf('{"colours":{"books":1,"dev":"--k2"}}')).toStrictEqual({
            colours: { dev: '--k2' },
        });
        expect(keptOf('{"colours":"--k2"}')).toStrictEqual({});
    });

    test('a release draws the step This Mac from what the shell read, through the engine it starts', () => {
        // Given - a shell that read a Mac short of room, and a release reaching its process by a silent double
        const shell: Shell = {
            app: 'Spwn',
            allow: () => undefined,
            drawn: () => undefined,
            keep: () => undefined,
            kept: () => undefined,
            mac: { chip: 'apple', free: 21_000_000_000 },
            system: 'macos',
        };
        const asked: string[] = [];
        const engine = stepsOn({
            shell,
            transport: lined((call) => {
                asked.push(call);
                return () => undefined;
            }),
            work: working(() => undefined),
        });

        // When - the Guide is read on its step This Mac
        let heard: unknown;
        engine.read('around/guide/this-mac', {}, (answer) => {
            heard = answer.state === 'read' ? answer.document.blocks[0] : answer;
        });

        // Then - the step says the room is short, as the shell read it, and the engine was asked its hypervisor
        expect(heard).toMatchObject({
            on: { badge: { text: '21 GB free, 50 GB needed', tone: 'warn' } },
        });
        expect(asked).toStrictEqual(['hypervisor.show']);
    });

    test('a page that draws the permissions reads them again each time the window comes back to the front', async () => {
        // Given - a release over a shell that counts its reads and hands the window's returns to the front
        let reads = 0;
        const returns = new Set<() => void>();
        const shell: Shell = {
            app: 'Spwn',
            allow: () => undefined,
            drawn: () => undefined,
            focused: (heard) => {
                returns.add(heard);
                return () => {
                    returns.delete(heard);
                };
            },
            keep: () => undefined,
            kept: () => undefined,
            network: {
                last: () => 'untried',
                open: () => undefined,
                reach: async () => await Promise.resolve('allowed'),
            },
            permissions: async () => {
                reads += 1;
                return await Promise.resolve({
                    login: 'granted',
                    notifications: reads > 2 ? 'granted' : 'not-asked',
                    'touch-id': 'granted',
                });
            },
            system: 'macos',
        };
        const work = working(() => undefined);
        const engine = stepsOn({
            shell,
            transport: lined(() => () => undefined),
            work,
        });
        let badge: unknown;
        const close = engine.read('around/guide/notifications', {}, (answer) => {
            const walk = answer.state === 'read' ? answer.document.blocks[0] : undefined;
            badge = walk?.kind === 'steps' ? walk.on.badge : undefined;
        });
        await work.settled();
        const before = badge;

        // When - the owner answered macOS's prompt and the window comes back to the front, then the page is closed
        for (const heard of returns) {
            heard();
        }
        await work.settled();
        close();

        // Then - the step was read again and says what macOS now says; a closed page listens no more, the window does
        expect([before, badge]).toStrictEqual([
            { text: 'Not asked', tone: 'plain' },
            { text: 'Granted', tone: 'ok' },
        ]);
        expect([reads, returns.size]).toStrictEqual([4, 1]);
    });
});
