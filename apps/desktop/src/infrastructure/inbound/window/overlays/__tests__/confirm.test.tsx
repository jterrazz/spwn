import { button, component, content, field } from '@jterrazz/test';
import { describe, expect, test } from 'vitest';

import { actOf } from '../../../../../application/fleet/acts.ts';
import {
    clock,
    FLEET,
    heard,
    holding,
    line,
} from '../../../../outbound/engine/fleet/__tests__/bench.ts';
import { engineFleet } from '../../../../outbound/engine/fleet/fleet.ts';
import { actsOf } from '../../../../outbound/engine/watched.ts';
import { Confirmation } from '../confirm.tsx';
import { Overlaid, useOverlays } from '../overlaid.tsx';
import type { Visitor } from './pressed.tsx';
import { aroundIn, fleetOf, NOW } from './world.ts';

const [MADE, SINCE] = ['0123456789abcdef', 'fedcba9876543210'];
const DOUBT = `doubt:${MADE}`;
const GONE = line({ answer: { id: 'm2', name: 'tmp-bench9' } });

const shown = (seen?: string, name = 'tmp-bench9', proof?: string) =>
    line({
        answer: {
            ...(proof === 'unproved' && { doubt: `doubt:${seen ?? ''}` }),
            id: 'm2',
            name,
            proof,
            seen,
        },
    });
const refused = (code: string, seen?: string) =>
    line({
        failure: {
            code,
            seen,
            subject:
                'tmp-bench9: the guest there may not be the one Spwn made. It would go for good with its disk of 50 GB',
            when: 'nothing was deleted',
        },
    });

const ignored = (): undefined => undefined;

function Page() {
    const overlays = useOverlays();
    return (
        <button
            onClick={(event) => {
                overlays.menu('m2', event.currentTarget);
            }}
            type="button"
        >
            Menu
        </button>
    );
}

// value: a name typed for the question, then its button.
async function type(visitor: Visitor, name = 'tmp-bench9') {
    await visitor.fill(field(`Type ${name} to confirm`), name);
    await visitor.click(button('Delete', { exact: true }));
}

// value: the question of a deletion, opened from the menu of a stopped machine, on an engine that answers later.
function deleting(proof?: string) {
    globalThis.history.replaceState(null, '', '#/machines');
    const engine = holding();
    const fleet = engineFleet({ acts: actsOf(), timer: clock(), transport: engine.transport });
    heard(fleet.devices);
    engine.of('machines.list')[0]?.tell(line({ answer: FLEET }));
    const tell = (call: string, said: ReturnType<typeof line>) => {
        engine.of(call).at(-1)?.tell(said);
    };
    const watches = () => engine.of('machines.list').length;
    for (const one of engine.of('machines.show')) {
        one.tell(shown(MADE, 'tmp-bench9', proof));
    }
    // value: the machines read again after an act the engine answered.
    const again = () => {
        tell('machines.list', line({ answer: FLEET }));
    };
    const words = () => engine.of('machines.delete').map(({ word }) => word);
    const open = async (visitor: Visitor, seen?: string, now = proof, reads?: () => void) => {
        await visitor.click(button('Menu'));
        await visitor.click(content('Delete…'));
        await visitor.see(content('Delete tmp-bench9?'));
        if (reads !== undefined) {
            reads();
            return;
        }
        tell('machines.show', shown(seen, 'tmp-bench9', now));
    };
    const drawn = (
        <Overlaid
            clock={() => NOW}
            fleet={fleet}
            pages={[{ Page, routes: ['machines'] }]}
            tabs={[]}
        />
    );
    return { again, drawn, open, tell, watches, words };
}

const UNREAD = 'The machine could not be read again. Nothing was deleted.';
const LOST = line({ failure: { code: 'machine.unreachable', when: 'Tart did not answer' } });
const notice = () => document.querySelector('.act-result span')?.textContent;
const question = () => document.querySelector('#ovl')?.textContent ?? '';
const entered = () => document.querySelector<HTMLInputElement>('[data-in=typed]')?.value;
const sent = (seen: string) => ({ seen, shown: 'tmp-bench9', target: 'm2', typed: 'tmp-bench9' });

describe('confirm', () => {
    test('a command that ends in a yes is drawn whole, and any other on its one line', async () => {
        // Given - the question that takes back a yes, then the one that restarts
        const fleet = fleetOf();
        const { view } = aroundIn(fleet);
        const inputs = { machine: 'domekitchen-linux' };

        // When - each is drawn
        const drawn = [];
        for (const name of ['servers.disable', 'machines.restart'] as const) {
            const act = actOf({ inputs, name }, view, fleet.built);
            const { html } = await component.render(
                <Confirmation
                    act={act}
                    answer={ignored}
                    copy={ignored}
                    meet={ignored}
                    view={view}
                />,
            );
            drawn.push(html.text.includes('data-whole'));
        }

        // Then - the first alone is read to its last word
        expect(drawn).toStrictEqual([true, false]);
    });

    test('a machine Spwn made is asked once and leaves with the mark of what was shown', async () => {
        // Given - a machine whose identity the engine proves
        const { drawn, open, tell, words } = deleting();
        let asked = '';
        await component.render(drawn, async (visitor) => {
            await open(visitor, MADE);
            asked = question();
            await type(visitor);
            tell('machines.delete', GONE);
            await visitor.gone(field('Type tmp-bench9 to confirm'));
        });

        // Then - one question, one call
        expect(asked).not.toContain('cannot be sure');
        expect(words()).toStrictEqual([sent(MADE)]);
    });

    test('a machine known to be in doubt is asked once, under that sentence', async () => {
        // Given - an engine that serves with the machine that nothing proves it
        const { drawn, open, tell, words } = deleting('unproved');
        let asked = '';
        await component.render(drawn, async (visitor) => {
            await open(visitor, MADE);
            asked = question();
            await type(visitor);
            tell('machines.delete', GONE);
            await visitor.gone(field('Type tmp-bench9 to confirm'));
        });

        // Then - the doubt and the line by its name in the one question, and one call with the mark of that doubt
        expect(asked).toContain('Spwn cannot be sure it made this machine');
        expect(asked).toMatch(/machines delete tmp-bench9(?!\S)/u);
        expect(words()).toStrictEqual([sent(DOUBT)]);
    });

    test('a doubtful machine that changed under its answer is asked about anew', async () => {
        // Given - the same doubt, then another guest under that name
        const { drawn, open, tell, words } = deleting('unproved');
        await component.render(drawn, async (visitor) => {
            await open(visitor, MADE);
            await type(visitor);
            tell('machines.delete', refused('machine.unproved', `doubt:${SINCE}`));
            await visitor.gone(field('Type tmp-bench9 to confirm'));
            tell('machines.show', shown(SINCE, 'tmp-bench9', 'unproved'));
            await visitor.see(content('This machine changed since', { exact: false }));
        });

        // Then - the name typed before answers nothing more
        expect(words()).toStrictEqual([sent(DOUBT)]);
    });

    test('a doubt read only once the question is open is said before anything is sent', async () => {
        // Given - a page that did not know of the doubt
        const { drawn, open, words } = deleting();
        await component.render(drawn, async (visitor) => {
            await open(visitor, MADE, 'unproved');
            await type(visitor);
            await visitor.see(
                content('Spwn cannot be sure it made this machine', { exact: false }),
            );
        });

        // Then - asked anew with that sentence, and nothing sent
        expect(words()).toStrictEqual([]);
    });

    test('a machine nothing proves is asked again in plain words, its name typed anew', async () => {
        // Given - a machine made before Spwn kept its identity
        const { again, drawn, open, tell, words } = deleting();
        const seen: unknown[] = [];
        await component.render(drawn, async (visitor) => {
            await open(visitor, MADE);
            await type(visitor);
            tell('machines.delete', refused('machine.unproved', DOUBT));
            await visitor.gone(field('Type tmp-bench9 to confirm'));
            tell('machines.show', shown(MADE));
            again();
            await visitor.see(
                content('Spwn cannot be sure it made this machine', { exact: false }),
            );
            seen.push(question(), entered(), words().length);
            await visitor.fill(field('Type tmp-bench9 to confirm'), 'tmp-bench');
            seen.push(document.querySelector<HTMLButtonElement>('#ovl .btn.dng')?.disabled);
            await type(visitor);
            tell('machines.delete', GONE);
            await visitor.gone(field('Type tmp-bench9 to confirm'));
        });

        // Then - what would be lost, an empty field, a closed button, and the mark of the refusal sent back
        expect(seen[0]).toMatch(/erases its 50\sGB disk and everything on it, for good\./u);
        expect(String(seen[0]).match(/disk/gu)).toHaveLength(1);
        expect(seen[0]).not.toContain('m2deleted');
        expect(seen.slice(1)).toStrictEqual(['', 1, true]);
        expect(words()).toStrictEqual([sent(MADE), sent(DOUBT)]);
    });

    test.each([
        ['a refusal', LOST],
        ['an answer that names no machine', line({ answer: { id: 'm2' } })],
    ])('a machine read as %s is not deleted, and its person sees why', async (_what, read) => {
        // Given - a question whose machine the engine could not say
        const { drawn, open, tell, words } = deleting();
        let said: unknown;
        await component.render(drawn, async (visitor) => {
            await open(visitor, MADE, undefined, () => {
                tell('machines.show', read);
            });
            await type(visitor);
            await visitor.gone(field('Type tmp-bench9 to confirm'));
            await visitor.see(button('Dismiss'));
            said = notice();
        });

        // Then - nothing left for the engine
        expect([said, words()]).toStrictEqual([UNREAD, []]);
    });

    test('a machine that changed, then cannot be read, is not asked about by its old name', async () => {
        // Given - a deletion refused because the machine is another one, which the engine then cannot say
        const { drawn, open, tell, words } = deleting();
        let said: unknown;
        await component.render(drawn, async (visitor) => {
            await open(visitor, MADE);
            await type(visitor);
            tell('machines.delete', refused('confirmation.changed', SINCE));
            await visitor.gone(field('Type tmp-bench9 to confirm'));
            tell('machines.show', LOST);
            await visitor.see(button('Dismiss'));
            said = [notice(), question()];
        });

        // Then - no question comes back, and the one call was the first
        expect(said).toStrictEqual([UNREAD, '']);
        expect(words()).toStrictEqual([sent(MADE)]);
    });

    test('a machine that changed since is asked again as it is now', async () => {
        // Given - another guest under the machine once the question was answered
        const { drawn, open, tell, watches, words } = deleting();
        const seen: unknown[] = [];
        let read = 0;
        await component.render(drawn, async (visitor) => {
            await open(visitor, MADE);
            await type(visitor);
            read = watches();
            tell('machines.delete', refused('confirmation.changed', SINCE));
            await visitor.gone(field('Type tmp-bench9 to confirm'));
            tell('machines.show', shown(SINCE, 'renamed'));
            await visitor.see(content('Delete renamed?'));
            read = watches() - read;
            seen.push(question(), entered(), words().length);
            await visitor.click(button('Cancel'));
            await visitor.gone(field('Type renamed to confirm'));
        });

        // Then - said once, under its present name, and nothing sent again without an answer
        expect(seen[0]).toContain(
            'This machine was renamed renamed. Deleting it cannot be undone.',
        );
        expect(read).toBeGreaterThan(0);
        expect(seen.slice(1)).toStrictEqual(['', 1]);
        expect(words()).toStrictEqual([sent(MADE)]);
    });
});
