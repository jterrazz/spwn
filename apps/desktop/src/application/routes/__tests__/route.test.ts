import { describe, expect, test } from 'vitest';

import { address, parsed, path, tabOf } from '../route.ts';

describe('route', () => {
    test('reads every route of the window from its address, with the filters of its query', () => {
        // Given - one address per page of the window
        const addresses = [
            '#/overview',
            '#/overview?calm=1',
            '#/overview/health',
            '#/overview/rules',
            '#/machines?q=dev&state=running&checks=fail&host=mac-mini&check=disk',
            '#/library/gallery?q=web&sector=Dev&tag=docker',
            '#/library/images',
            '#/library/webdev',
            '#/journal?machine=tmp-bench9&rule=0&result=failed&night=2',
            '#/devices',
            '#/extensions',
            '#/extensions/accounts',
            '#/settings',
            '#/machine/domekitchen-linux/overview',
            '#/machine/mac-mini/machines',
            '#/machine/domekitchen-linux/usage',
        ];

        // Then - each is its page, and written back it is the same address
        expect(addresses.map((each) => parsed(each).route)).toStrictEqual([
            { page: 'overview', query: {} },
            { page: 'overview', query: { calm: '1' } },
            { page: 'health' },
            { page: 'rules' },
            {
                page: 'machines',
                query: {
                    check: 'disk',
                    checks: 'fail',
                    host: 'mac-mini',
                    q: 'dev',
                    state: 'running',
                },
            },
            { page: 'library', query: { q: 'web', sector: 'Dev', tag: 'docker' } },
            { page: 'images' },
            { id: 'webdev', page: 'machinefile' },
            {
                page: 'journal',
                query: { machine: 'tmp-bench9', night: '2', result: 'failed', rule: '0' },
            },
            { page: 'devices' },
            { page: 'extensions' },
            { id: 'accounts', page: 'extension' },
            { page: 'settings' },
            { machine: 'domekitchen-linux', page: 'machine', tab: 'overview' },
            { machine: 'mac-mini', page: 'machine', tab: 'machines' },
            { machine: 'domekitchen-linux', page: 'machine', tab: 'usage' },
        ]);
        expect(addresses.map((each) => address(parsed(each).route))).toStrictEqual(addresses);
        expect(addresses.map((each) => parsed(each).moved)).toStrictEqual(
            addresses.map(() => false),
        );
    });

    test('writes the filters in the order of the page, and drops an empty one and a key the page does not filter by', () => {
        // Given - a query written out of order, with an empty filter and a word Machines does not read
        const read = parsed('#/machines?state=stopped&q=&colour=red&host=mac-mini');

        // Then - the address keeps the page's order and only the filters that hold a value, and says it moved
        expect(read.route).toStrictEqual({
            page: 'machines',
            query: { host: 'mac-mini', state: 'stopped' },
        });
        expect(address(read.route)).toBe('#/machines?state=stopped&host=mac-mini');
        expect(read.moved).toBe(true);
    });

    test('takes a bare Library, a bare machine and an address it does not know to a page', () => {
        // Given - the short forms, and an address of nothing
        const short = ['#/library', '#/machine/web-server', '', '#/', '#/nowhere/at/all'];

        // Then - each lands on its page and says the address moved, so the window replaces it
        expect(
            short.map((each) => [address(parsed(each).route), parsed(each).moved]),
        ).toStrictEqual([
            ['#/library/gallery', true],
            ['#/machine/web-server/overview', true],
            ['#/overview', true],
            ['#/overview', true],
            ['#/overview', true],
        ]);
    });

    test('keeps a name with a space or a slash whole in its segment', () => {
        // Given - a machine whose name a reader would cut
        const route = { machine: 'a b/c', page: 'machine', tab: 'overview' } as const;

        // Then - its segment is escaped, and read back whole
        expect(address(route)).toBe('#/machine/a%20b%2Fc/overview');
        expect(parsed(address(route)).route).toStrictEqual(route);
    });

    test('names the place of a route as the sidebar marks it, with no query', () => {
        // Given - a filtered list, a sub-page, a Machinefile and a machine's tab
        const places = [
            parsed('#/machines?state=running').route,
            parsed('#/overview/health').route,
            parsed('#/library/webdev').route,
            parsed('#/machine/web-server/usage').route,
        ];

        // Then - the place is the path alone
        expect(places.map(path)).toStrictEqual([
            'machines',
            'overview/health',
            'library/webdev',
            'machine/web-server/usage',
        ]);
    });

    test('opens Overview for a tab the machine lacks, and keeps a tab it has', () => {
        // Given - a machine with Overview, Machinefile and Usage
        const tabs = ['overview', 'machinefile', 'usage'];

        // Then - a tab it lacks is Overview, one it has stays
        expect(tabOf('backups', tabs)).toBe('overview');
        expect(tabOf('usage', tabs)).toBe('usage');
    });

    test('an address 0.1.0 kept for a space that is gone opens on the Command post of the machines', () => {
        // Given - what a window of 0.1.0 may have kept, a page of Agent and one of OS
        const kept = ['#/agent', '#/agent/overview', '#/os', '#/os/overview?q=dev'];

        // Then - each is the Command post, and its address is written again
        expect(kept.map((each) => parsed(each))).toStrictEqual(
            kept.map(() => ({ moved: true, route: { page: 'overview', query: {} } })),
        );
    });
});
