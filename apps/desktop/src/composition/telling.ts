import type { Permissions, Shell } from '../application/gateway/shell.ts';
import type { Work } from '../application/gateway/work.ts';

// invariant: the engine knows of the permissions only what the window tells it, so each press of Open at login, and each
// invariant: ask of Local Network that finds another word than the last, wherever it is drawn, is followed by a new read
// invariant: of macOS told to the engine. The press waits for neither.
/** The `shell`, whose Open at login and Local Network have the engine told what macOS holds once either was pressed. */
export function telling(shell: Shell, work: Work, tell: (read: Permissions) => void): Shell {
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
    return {
        ...shell,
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
