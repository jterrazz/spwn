import { stdout } from 'node:process';

// invariant: this program loads the door the way Bun loads an embedded addon by itself, which the engine never does:
// it is how a test learns the name Bun gives the door in a temporary folder, to plant another file under it. The
// system is asked of the global `process`: of one imported, the bundler embeds the doors of both.
const embedded: unknown =
    process.platform === 'darwin'
        ? await import('../../../../../../../../../.artifacts/door/darwin-arm64.door', {
              with: { type: 'file' },
          })
        : await import('../../../../../../../../../.artifacts/door/linux-arm64.door', {
              with: { type: 'file' },
          });

const path: unknown =
    typeof embedded === 'object' && embedded !== null ? Reflect.get(embedded, 'default') : undefined;
process.dlopen({ exports: {} }, typeof path === 'string' ? path : '');
stdout.write('loaded by Bun\n');
