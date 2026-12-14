#!/bin/bash
[ -z "$(mise ls --missing 2>/dev/null)" ] && [ -x "$HOME/.local/bin/pnpm" ]
