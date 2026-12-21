# Start work

Keep your projects here. The job installs tools in your home. To use them
from a new shell, run the following command.

```sh
export PATH="$HOME/.local/bin:$HOME/.local/share/mise/shims:$HOME/.bun/bin:$PATH"
```

Sign in with `claude auth login` and check with `claude auth status`.
Keep your credentials out of this folder. Review the installed skills under
`~/.claude/skills` before using them on private files.

If you have the headless browser, select it for the current shell.

```sh
export AGENT_BROWSER_EXECUTABLE_PATH="$HOME/.local/bin/chromium"
export HYPERFRAMES_BROWSER_PATH="$HOME/.local/bin/chromium"
```

For the analysis job, run `sh ~/work/notebook.sh` to try the Python kernel.
For the video job, run `sh ~/work/render.sh` to check the editor and make
a sample video. You can inspect each script here before running it.
