import { mockIPC } from '@tauri-apps/api/mocks';

// value: the development entry runs against its usual fleet. Only the Tauri process is absent from the browser.
const root = document.createElement('div');
root.id = 'desktop';
root.style.display = 'contents';
document.body.append(root);

// value: the first frame the process was asked to show, before a later render could hide a second set of controls.
function frame(): null | Readonly<Record<string, number | string>> {
    const panel = root.querySelector('.win');
    const lights = root.querySelector('.nav .lights .lt');
    if (panel === null) {
        return null;
    }
    const { x, y, width, height } = panel.getBoundingClientRect();
    const { borderRadius, boxShadow } = getComputedStyle(panel);
    const controls = lights === null ? 'absent' : getComputedStyle(lights).visibility;
    return { x, y, width, height, borderRadius, boxShadow, controls };
}

mockIPC(
    (command) => {
        if (command === 'window_asked') {
            return { app: 'Spwn Next', dev: true, words: ['--page', 'overview'] };
        }
        if (command === 'window_ready') {
            root.dataset.firstFrame ??= JSON.stringify(frame());
            return true;
        }
        return null;
    },
    { shouldMockEvents: true },
);

await import('./next.ts');
