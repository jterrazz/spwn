#!/bin/bash
[ -x "$HOME/.local/bin/pnpm" ] && [ -z "$(mise ls --missing 2>/dev/null)" ]
