import type { Permissions, Shell } from '../application/gateway/shell.ts';
import type { Work } from '../application/gateway/work.ts';

// invariant: the engine knows of Open at login only what the window tells it, so each press of the switch, wherever it
// invariant: is drawn, is followed by a new read of macOS told to the engine. The press waits for neither.
/** The `shell`, whose switch Open at login has the engine told what macOS holds once it was pressed. */
export function telling(shell: Shell, work: Work, tell: (read: Permissions) => void): Shell {
    const { login, network, permissions } = shell;
    if (login === undefined || network === undefined || permissions === undefined) {
        return shell;
    }
    return {
        ...shell,
        login: async (on) => {
            const switched = await login(on);
            work.begin(async () => {
                const said = await permissions();
                if (said !== undefined) {
                    tell({ ...said, 'local-network': network.last() });
                }
            });
            return switched;
        },
    };
}
