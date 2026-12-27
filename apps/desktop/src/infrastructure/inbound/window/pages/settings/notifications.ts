import type { Permission } from '../../../../../application/fleet/model.ts';
import { usePage } from '../../shell/context.tsx';
import type { Seen } from './trusts.ts';

// value: the row of the permission macOS asks the owner once for, by the name the engine says it under.
export const NOTIFICATIONS = 'Notifications';

/** The one press of the row of Notifications, and what the row says in place of the engine's word when it says more. */
export type Notified = {
    readonly label: string;
    readonly press: () => void;
    readonly seen?: Seen;
};

const DENIED: Seen = {
    does: 'Turn Spwn on in System Settings, under Notifications.',
    tone: 'bad',
    word: 'Denied',
};

// invariant: macOS asks the owner once. The row has it ask while it never did, by the call the Guide's step makes, so a
// invariant: step skipped there is not lost; once macOS refused, only its own list can turn them on, so the row opens it.
// invariant: Nothing is offered once allowed, where macOS was not read, nor where no process can ask.
export function useNotified(): (permission: Permission) => Notified | undefined {
    const { shell } = usePage();
    const { notify, notifyPane } = shell ?? {};
    return ({ name, state }) => {
        const list = { label: 'Open System Settings', press: notifyPane, seen: DENIED };
        const offers = {
            denied: list,
            missing: list,
            'not-asked': { label: 'Allow', press: notify },
        };
        const offered = Object.entries(offers).find(([when]) => when === state)?.[1];
        return name !== NOTIFICATIONS || offered?.press === undefined
            ? undefined
            : { ...offered, press: offered.press };
    };
}
