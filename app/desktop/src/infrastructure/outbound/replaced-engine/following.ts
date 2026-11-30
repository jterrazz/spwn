import type { Navigation } from '@spwn/extension';

import { StateMirror } from '../../../../../../__legacy__/machines/apps/desktop/src/application/use-cases/mirror.ts';
import {
    judgedOf,
    reachOf,
} from '../../../../../../__legacy__/machines/apps/desktop/src/application/use-cases/reach.ts';
import { STATE_REVISION } from '../../../../../../__legacy__/machines/apps/desktop/src/domain/fit.ts';
import type { Unfit } from '../../../../../../__legacy__/machines/apps/desktop/src/domain/fit.ts';
import { Client } from '../../../../../../__legacy__/machines/apps/desktop/src/infrastructure/outbound/engine-link/client.ts';
import type { Engine, EngineLine } from '../../../application/gateway/engine.ts';
import { field } from './fields.ts';
import { navigationOf } from './navigation.ts';
import { paged } from './pages.ts';

type Transport = ConstructorParameters<typeof Client>[0];

type Link = Parameters<Parameters<Client['link']>[0]>[0];

type Fit = ReturnType<StateMirror['fitOf']>;

// invariant: running or stopped is what `engine.read` answers, and a read that fails is said as it failed.
async function read(client: Client): Promise<EngineLine> {
    try {
        const reading = await client.call('engine.read', {});
        switch (reading.State) {
            case 'not-installed': {
                return { at: undefined, state: 'absent' };
            }
            case 'running': {
                return { state: 'running', version: reading.Version };
            }
            case 'stopped': {
                return { state: 'stopped' };
            }
        }
    } catch (error) {
        return { said: error instanceof Error ? error.message : String(error), state: 'unread' };
    }
}

// invariant: the released engine gives its verdict as a word and no sentence: the word is said as it reads, the side
// invariant: it names older, and the revision of its state the replaced desktop reads.
function unfit(fit: Unfit): string {
    return fit === 'app-older'
        ? `The engine answers, and speaks a newer revision of its state than revision ${String(STATE_REVISION)}, the one Spwn Next reads. Spwn Next shows nothing until they match: update Spwn Next.`
        : `The engine answers, and speaks an older revision of its state than revision ${String(STATE_REVISION)}, the one Spwn Next reads. Spwn Next shows nothing until they match: update Spwn.`;
}

// invariant: whether an engine answers and whether it fits are the replaced desktop's own judgement, `reachOf` over
// invariant: `judgedOf` and the mirror's verdict. `undefined` is an engine that answers and fits: it is read next.
// invariant: One that answers and refused the hello says its refusal; one not judged yet is `judging` for as long
// invariant: as it gives no verdict, an engine that refuses its state stream among them, and nothing of it is read.
function met(link: Link | undefined, fit: Fit): EngineLine | undefined {
    const reach = reachOf(link === undefined ? undefined : judgedOf(link, fit));
    switch (reach.kind) {
        case 'answering': {
            if (link?.kind === 'open' && link.refused !== undefined) {
                return { said: link.refused.message, state: 'unread' };
            }
            return fit === 'fits' ? undefined : { state: 'judging' };
        }
        case 'connecting': {
            return { state: 'connecting' };
        }
        case 'incompatible': {
            return { said: unfit(reach.fit), state: 'incompatible' };
        }
        case 'unanswered': {
            return { at: reach.socket, state: 'absent' };
        }
    }
}

function named(values: unknown): string[] {
    return (Array.isArray(values) ? values : [])
        .map((value) => field(value, 'Name'))
        .filter((name) => typeof name === 'string');
}

// invariant: the Macs and their machines are the view `machines.list` of the mirror, read by the names of its
// invariant: fields. A view not read yet, or refused, lists none and is said unread, with the engine's refusal
// invariant: when it gave one: a group that lists nothing beside an engine that runs is never read as no machine.
function listed(mirror: StateMirror): Navigation {
    const reading = mirror.reading('machines.list');
    if (reading.kind !== 'read') {
        const marked = mirror.refusedOf('machines.list');
        const refused = marked === undefined ? undefined : `the engine marked it ${marked}`;
        const why = reading.kind === 'failed' ? reading.error.message : refused;
        return navigationOf([], why === undefined ? {} : { why });
    }
    const macs: unknown = field(field(reading.out, 'All'), 'Macs');
    return navigationOf(
        (Array.isArray(macs) ? macs : []).flatMap((mac: unknown) => {
            const name = field(mac, 'Name');
            return typeof name === 'string'
                ? [
                      {
                          here: field(mac, 'ThisMac') === true,
                          machines: named(field(mac, 'VMs')),
                          name,
                      },
                  ]
                : [];
        }),
        undefined,
    );
}

// invariant: whether the engine is one nothing is read from, told by the judgement the line is said with. A page
// invariant: asks nothing else beyond the stream, and no frame is sent for it.
function silenced(client: Client, mirror: StateMirror): Parameters<typeof paged>[3] {
    return (told) => {
        let link: Link | undefined;
        const say = (): void => {
            const fit = link?.kind === 'open' ? mirror.fitOf(link.hello) : undefined;
            told(link !== undefined && met(link, fit) !== undefined);
        };
        const unjudge = mirror.subscribeFit(say);
        const unlink = client.link((next) => {
            link = next;
            say();
        });
        return () => {
            unlink();
            unjudge();
        };
    };
}

/** The engine followed over one transport of the replaced desktop's link: a shape changed, never a judgement. */
export function following(transport: Transport): Engine {
    const client = new Client(transport);
    const mirror = new StateMirror(client);
    return {
        list: (heard) => {
            heard([]);
            return () => undefined;
        },
        navigate: (heard) => {
            heard(listed(mirror));
            return mirror.subscriberOf('machines.list')(() => {
                heard(listed(mirror));
            });
        },
        read: (page, _asked, heard) => paged(mirror, page, heard, silenced(client, mirror)),
        act: async (call) =>
            await Promise.resolve({
                state: 'refused',
                why: `Spwn Next makes no call of this engine: ${call.call} was not made.`,
            }),
        follow: (heard) => {
            let link: Link | undefined;
            let asked = {};
            const say = async (): Promise<void> => {
                const mine = {};
                asked = mine;
                const fit = link?.kind === 'open' ? mirror.fitOf(link.hello) : undefined;
                const line = met(link, fit) ?? (await read(client));
                if (asked === mine) {
                    heard(line);
                }
            };
            const unjudge = mirror.subscribeFit(() => {
                void say();
            });
            const unlink = client.link((next) => {
                link = next;
                void say();
            });
            return () => {
                asked = {};
                unlink();
                unjudge();
            };
        },
    };
}
