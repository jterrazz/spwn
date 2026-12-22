import { button, component, content, field } from '@jterrazz/test';
import { describe, expect, test } from 'vitest';

import {
    clock,
    FLEET,
    heard,
    holding,
    line,
} from '../../../../outbound/engine/fleet/__tests__/bench.ts';
import { engineFleet } from '../../../../outbound/engine/fleet/fleet.ts';
import { actsOf } from '../../../../outbound/engine/watched.ts';
import { module as library } from '../../pages/library/page.tsx';
import { Overlaid } from '../overlaid.tsx';
import { NOW } from './world.ts';

const row = (unproved?: string) =>
    line({ answer: { images: [{ name: 'macos', state: 'older', system: 'darwin', unproved }] } });

const REFUSED = line({
    failure: {
        code: 'image.unproved',
        repair: 'try `spwn images update macos --unproved macos` if nothing of yours is in it',
        subject: 'macos: Spwn could not compare it with the guest it made there',
        when: 'Spwn cannot tell whether it made that guest',
    },
});

// value: the images page, on an engine that refused an update of a guest the list did not doubt.
function refusing() {
    globalThis.history.replaceState(null, '', '#/library/images');
    const engine = holding();
    const fleet = engineFleet({ acts: actsOf(), timer: clock(), transport: engine.transport });
    heard(fleet.devices);
    engine.of('machines.watch')[0]?.tell(line({ each: FLEET }));
    engine.of('devices.list')[0]?.tell(line({ answer: { devices: [] } }));
    const tell = (call: string, said: ReturnType<typeof line>) => {
        for (const one of engine.of(call)) {
            one.tell(said);
        }
    };
    return {
        drawn: <Overlaid clock={() => NOW} fleet={fleet} pages={[library]} tabs={[]} />,
        engine,
        tell,
    };
}

const result = () => document.querySelector('.act-result')?.textContent ?? '';

describe('offered', () => {
    test('a refusal for a doubt leads to its question, which is answered by the name typed once', async () => {
        // Given - an update the engine refused, and a list that says the doubt when read again
        const { drawn, engine, tell } = refusing();
        const seen: number[] = [];
        await component.render(drawn, async (visitor) => {
            tell('images.list', row());
            await visitor.click(button('Update…'));
            await visitor.click(button('Update', { exact: true }));
            tell('images.update', REFUSED);
            await visitor.click(button('Look, then update…'));
            seen.push(engine.of('images.update').length);
            tell('images.list', row('unread'));
            await visitor.fill(field('Type macos to confirm'), 'macos');
            seen.push(engine.of('images.update').length);
            await visitor.click(button('Update', { exact: true }));
            tell('images.update', REFUSED);
            await visitor.gone(button('Look, then update…'));
        });

        // Then - nothing was sent before the name, and the second refusal offers nothing new
        expect(seen).toStrictEqual([1, 1]);
        expect(engine.of('images.update').map((one) => one.input)).toStrictEqual([
            { image: 'macos' },
            { image: 'macos', unproved: 'macos' },
        ]);
    });

    test.each([
        ['is no longer in doubt', row(), 'It changed since then. See it in System images.'],
        [
            'cannot be read again',
            line({ failure: { code: 'image.host-failed', when: 'no list' } }),
            'The images could not be read again. Nothing changed.',
        ],
    ])('an image that %s opens no question', async (_what, answer, said) => {
        // Given - an update refused for a doubt
        const { drawn, engine, tell } = refusing();
        let told = '';
        await component.render(drawn, async (visitor) => {
            tell('images.list', row());
            await visitor.click(button('Update…'));
            await visitor.click(button('Update', { exact: true }));
            tell('images.update', REFUSED);
            await visitor.click(button('Look, then update…'));
            tell('images.list', answer);
            await visitor.see(content(said, { exact: false }));
            told = result();
        });

        // Then - what the list says now, and no second update
        expect(told).toContain(said);
        expect(engine.of('images.update')).toHaveLength(1);
    });
});
