import type { Permissions, Shell } from '../application/gateway/shell.ts';
import type { Work } from '../application/gateway/work.ts';
import type { Timer } from '../infrastructure/outbound/engine/watched.ts';
import { answering } from './answered.ts';

// invariant: the engine knows of the permissions only what the window tells it, so each press of Open at login, and each
// invariant: ask of Local Network that finds another word than the last, wherever it is drawn, is followed by a new read
// invariant: of macOS told to the engine. The press waits for neither.
// invariant: The Allow of the notifications asks macOS once, then reads it until the owner answered, and never before a
// invariant: press: its prompt never brings the window back to the front, so nothing else would say it was answered.
/** The `shell`, whose Open at login, Local Network and notifications have the engine told what macOS holds once pressed. */
export function telling(
    shell: Shell,
    work: Work,
    tell: (read: Permissions) => void,
    after: Timer['after'],
): Shell {
    const { login, network, permissions } = shell;
    if (login === undefined || network === undefined || permissions === undefined) {
        return shell;
    }
    const again = (): void => {
        work.begin(async () => {
            const said = await permissions();
            if (said !== undefined) {
                tell({ ...said, 'local-network': network.last() });
            }
        });
    };
    const answered = answering(permissions, work, after);
    return {
        ...shell,
        notify: () => {
            shell.allow();
            answered((said) => {
                tell({ ...said, 'local-network': network.last() });
            });
        },
        login: async (on) => {
            const switched = await login(on);
            again();
            return switched;
        },
        network: {
            ...network,
            reach: async () => {
                const before = network.last();
                const found = await network.reach();
                if (found !== before) {
                    again();
                }
                return found;
            },
        },
    };
}
