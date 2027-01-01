import type { KeyboardEvent } from 'react';

function horizontal(e: KeyboardEvent<HTMLDivElement>, target: HTMLElement, targets: HTMLElement[]) {
    const left = e.key === 'ArrowLeft';
    const parent = target.closest('.nh');
    if (parent) {
        const toggle = parent.querySelector<HTMLElement>('.fold:not([hidden])');
        if (toggle && toggle.getAttribute('aria-expanded') === String(left)) {
            e.preventDefault();
            toggle.click();
            return false;
        }
        return !left && Boolean(toggle);
    }
    if (left) {
        e.preventDefault();
        targets
            .slice(0, targets.indexOf(target))
            .findLast((t) => t.classList.contains('host'))
            ?.focus();
    }
    return false;
}
export function step(e: KeyboardEvent<HTMLDivElement>, select: (id: string) => void) {
    if (!(e.target instanceof HTMLElement)) {
        return;
    }
    if (e.altKey || e.ctrlKey || e.metaKey || !e.target.matches('.ni')) {
        return;
    }
    const targets = Array.from(e.currentTarget.querySelectorAll<HTMLElement>('.ni'));

    if ((e.key === 'ArrowLeft' || e.key === 'ArrowRight') && !horizontal(e, e.target, targets)) {
        return;
    }
    const delta = { ArrowDown: 1, ArrowUp: -1, ArrowRight: 1 }[e.key];
    if (delta === undefined) {
        return;
    }
    e.preventDefault();
    const next = targets[targets.indexOf(e.target) + delta];
    if (!next) {
        return;
    }
    next.focus();

    if (next.dataset.target !== undefined) {
        select(next.dataset.target);
    }
}
