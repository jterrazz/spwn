import { StateMirror } from '../../../../../../__legacy__/machines/apps/desktop/src/application/use-cases/mirror.ts';
import {
    judgedOf,
    reachOf,
} from '../../../../../../__legacy__/machines/apps/desktop/src/application/use-cases/reach.ts';
import { Client } from '../../../../../../__legacy__/machines/apps/desktop/src/infrastructure/outbound/engine-link/client.ts';
import type { Engine, EngineLine } from '../../../application/gateway/engine.ts';

type Transport = ConstructorParameters<typeof Client>[0];

type Link = Parameters<Parameters<Client['link']>[0]>[0];

type Reading = Awaited<ReturnType<typeof read>>;

async function read(client: Client) {
    return await client.call('engine.read', {});
}

function lineOf(reading: Reading): EngineLine {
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
}

// invariant: every judgement is the replaced desktop's own: whether an engine answers and whether it fits are
// invariant: `reachOf` over `judgedOf` and the mirror's verdict, and running or stopped is what `engine.read`
// invariant: answers. This file changes a shape and never a judgement, and an engine is read only once it fits.
/** The engine followed over one transport of the replaced desktop's link. */
export function following(transport: Transport): Engine {
    const client = new Client(transport);
    const mirror = new StateMirror(client);
    return {
        follow: (heard) => {
            let link: Link | undefined;
            let asked = {};
            const say = (): void => {
                const mine = {};
                asked = mine;
                const fit = link?.kind === 'open' ? mirror.fitOf(link.hello) : undefined;
                const reach = reachOf(link === undefined ? undefined : judgedOf(link, fit));
                switch (reach.kind) {
                    case 'answering': {
                        if (fit !== 'fits') {
                            heard({ state: 'connecting' });
                            return;
                        }
                        read(client).then(
                            (reading) => {
                                if (asked === mine) {
                                    heard(lineOf(reading));
                                }
                            },
                            (error: unknown) => {
                                if (asked === mine) {
                                    heard({
                                        said:
                                            error instanceof Error ? error.message : String(error),
                                        state: 'unread',
                                    });
                                }
                            },
                        );
                        return;
                    }
                    case 'connecting': {
                        heard({ state: 'connecting' });
                        return;
                    }
                    case 'incompatible': {
                        heard({
                            older: reach.fit === 'app-older' ? 'desktop' : 'engine',
                            state: 'incompatible',
                        });
                        return;
                    }
                    case 'unanswered': {
                        heard({ at: reach.socket, state: 'absent' });
                    }
                }
            };
            const unjudge = mirror.subscribeFit(say);
            const unlink = client.link((next) => {
                link = next;
                say();
            });
            return () => {
                asked = {};
                unlink();
                unjudge();
            };
        },
    };
}
