# Start work

Downloads: Ubuntu chooses signed packages at plan time. Python and npm resolve dependencies during setup for analysis and video respectively. The browser uses a locally pinned archive hash.

Once setup finishes, inspect the sample and run it in this guest.

```sh
export PATH="$HOME/.local/bin:$PATH"
sh ~/work/sample/run.sh
```

Everything in the sample is fictional. Reruns replace its outputs.
Keep projects outside `~/work/sample`. Remove that folder when finished.
Applying the job again can restore its managed files.

Once Claude is signed in, you can ask it to help with your own work.
Use `claude auth login`, then `claude auth status`. Review the skills in
`~/.claude/skills` before using them on private files. Keep credentials
out of this folder and check drafts and changes before sharing them.
