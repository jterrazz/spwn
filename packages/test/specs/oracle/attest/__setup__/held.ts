import { opened } from './container.ts';

// value: a real run stopped midway, as a program: it opens its container, says its name, and waits to be killed.
const container = opened();
process.stdout.write(`${container.name}\n`);
await new Promise(() => {
    setInterval(() => {}, 1000);
});
