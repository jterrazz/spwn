export type Trail = {
    readonly ahead: readonly string[];
    readonly at: string;
    readonly behind: readonly string[];
};

export const START: Trail = { ahead: [], at: '#/overview', behind: [] };

export function opened(trail: Trail, to: string): Trail {
    if (to === trail.at) {
        return trail;
    }
    return { ahead: [], at: to, behind: [...trail.behind, trail.at] };
}

export function filtered(trail: Trail, to: string): Trail {
    return to === trail.at ? trail : { ...trail, at: to };
}

export function arrived(trail: Trail, to: string): Trail {
    if (to === trail.at) {
        return trail;
    }
    if (trail.behind.at(-1) === to) {
        return { ahead: [trail.at, ...trail.ahead], at: to, behind: trail.behind.slice(0, -1) };
    }
    if (trail.ahead[0] === to) {
        return { ahead: trail.ahead.slice(1), at: to, behind: [...trail.behind, trail.at] };
    }
    return opened(trail, to);
}
