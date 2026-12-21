set -eu
cd "$HOME/work"
umask 077
rm -f kernel.txt
"$HOME/.local/share/uv/tools/jupyterlab/bin/python" - <<'PY'
from nbclient import NotebookClient
from nbformat.v4 import new_code_cell, new_notebook

book = new_notebook(cells=[new_code_cell("6 * 7")])
NotebookClient(book, kernel_name="python3").execute()
if book.cells[0].outputs[0].data["text/plain"] != "42":
    raise RuntimeError("The kernel returned an unexpected answer")
PY
printf 'python3 answered 42\n' | tee kernel.txt
