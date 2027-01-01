import type { KeyboardEvent } from 'react';

// value: how many machines a row is under.
const depthOf = ({ dataset }: HTMLElement): number => Number(dataset.depth ?? 0);

function horizontal(e: KeyboardEvent<HTMLDivElement>, target: HTMLElement, targets: HTMLElement[]) {
    const left = e.key === 'ArrowLeft';
    const row = target.closest('.nh, .guest-row');
    const toggle = row?.querySelector<HTMLElement>('.fold:not([hidden])');
    if (toggle && toggle.getAttribute('aria-expanded') === String(left)) {
        e.preventDefault();
        toggle.click();
        return false;
    }
    if (!left) {
        return Boolean(toggle);
    }
    if (!target.classList.contains('host')) {
        e.preventDefault();
        targets
            .slice(0, targets.indexOf(target))
            .findLast((t) => t.classList.contains('host') || depthOf(t) < depthOf(target))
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
