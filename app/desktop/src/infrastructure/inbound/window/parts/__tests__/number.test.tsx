import { component } from '@jterrazz/test';
import { flushSync } from 'react-dom';
import { createRoot } from 'react-dom/client';
import { describe, expect, test, vi } from 'vitest';

import { Reading } from '../number.tsx';

describe('number', () => {
    test.each(['hidden', 'covered'])(
        'a change settles, a %s view jumps to the latest figure',
        async (how) => {
            // Given - the load changes from 20 to 100 and the window hides halfway
            const values: number[] = [];
            await component.render((container) => {
                const root = createRoot(container);
                const render = (value: number) => {
                    flushSync(() => {
                        root.render(<Reading value={value} />);
                    });
                };
                const visibility = vi.spyOn(document, 'hidden', 'get').mockReturnValue(false);
                let frame: FrameRequestCallback | undefined;
                const request = vi
                    .spyOn(globalThis, 'requestAnimationFrame')
                    .mockImplementation((callback) => {
                        frame = callback;
                        return 5;
                    });
                const motion = vi
                    .spyOn(globalThis, 'matchMedia')
                    .mockReturnValue(globalThis.matchMedia('not all'));
                const clock = vi.spyOn(performance, 'now').mockReturnValue(0);
                try {
                    render(20);
                    render(100);
                    values.push(Number(container.textContent));
                    flushSync(() => {
                        frame?.(120);
                    });
                    values.push(Number(container.textContent));
                    const covered = how === 'covered';
                    visibility.mockReturnValue(!covered);
                    document.documentElement.classList.toggle('window-paused', covered);
                    flushSync(() => {
                        document.dispatchEvent(
                            new Event(covered ? 'spwn-window-change' : 'visibilitychange'),
                        );
                    });
                    values.push(Number(container.textContent));
                    render(110);
                    values.push(Number(container.textContent));
                } finally {
                    document.documentElement.classList.remove('window-paused');
                    request.mockRestore();
                    visibility.mockRestore();
                    motion.mockRestore();
                    clock.mockRestore();
                }
                return () => {
                    root.unmount();
                };
            });
            // Then - one intermediate frame before both hidden values settle immediately
            expect(values).toStrictEqual([20, 90, 100, 110]);
        },
    );
});
