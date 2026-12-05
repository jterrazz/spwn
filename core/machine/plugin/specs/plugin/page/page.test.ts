import { compose } from '../../../composition.ts';
import { Shelf } from '../__setup__/shelf.adapter.ts';

const brick = compose({ shelf: new Shelf() });

describe('page', () => {
    test('a machine has a Plugins page that lists what it carries, and offers to install, update and remove', () => {
        // Given - the page the plugin brick gives
        const [page] = brick.pages ?? [];

        // When - it is read for a machine that carries git
        const drawn = JSON.stringify(
            page?.blocks?.(
                '{"machine":"dev","plugins":[{"plugin":"@spwn/git","way":"apt","names":["git"],"added":[]}]}',
            ),
        );

        // Then - it is answered by the list, declares the three acts, and the page offers the install; each row updates
        // Then - and removes the plugin as the call's named target, on its name typed again (amendment 150 (b))
        expect([page?.id, page?.answers, page?.acts]).toStrictEqual([
            'plugins',
            'plugins.list',
            ['plugins.install', 'plugins.update', 'plugins.remove'],
        ]);
        expect(drawn).toContain(
            '"actions":[{"kind":"call","arguments":{"machine":"dev"},"asks":{"kind":"name","input":"plugin"},"call":"plugins.install","label":"Install a plugin","weight":"primary"}]',
        );
        expect(drawn).toContain(
            '{"kind":"call","arguments":{"machine":"dev"},"asks":{"kind":"name","input":"plugin"},"call":"plugins.update","label":"Update","target":"@spwn/git","weight":"plain"}',
        );
        expect(drawn).toContain(
            '{"kind":"call","arguments":{"machine":"dev"},"asks":{"kind":"name","input":"plugin"},"call":"plugins.remove","label":"Remove","target":"@spwn/git","weight":"danger"}',
        );
    });
});
