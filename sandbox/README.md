# sandbox

Tier R: a test that runs real programs declares it with `real.describe`, in a `*.real.test.ts`, and runs in a box of its own on a marked Linux guest (`make real`), or under the contract convention in the marked macOS VM. It owns the box (`src/linux`: `enter.sh`, `inside.sh`, `run.sh`, the bind check), the convention (`src/macos`), the init (`native/init`) and the one table of tiers (`src/tiers.ts`). It never reaches the product: no product or emulator file imports it, and it imports no member.
