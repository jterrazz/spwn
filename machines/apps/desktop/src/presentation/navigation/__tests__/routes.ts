import { keyTyped } from '../../../domain/machines/machines';
import { machineRoute } from '../route';
import type { Route, Tab } from '../route';

// value: the route of a machine a test names by the text an owner would type, as a link from outside does.
export function routeTo(name: string, tab: Tab = 'Overview'): Route {
    return machineRoute(keyTyped(name), tab);
}
