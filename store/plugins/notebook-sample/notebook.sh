set -eu
umask 077
mkdir -p "$HOME/work/sample"
cd "$HOME/work/sample"
# invariant: the tools of a sample are given a home of their own, so no setting or startup file of the person's is read.
room=$(mktemp -d /tmp/job-sample.XXXXXX)
trap 'rm -rf -- "$room"' EXIT
export PATH="$PATH:$HOME/.local/bin"
lab=$(dirname "$(readlink -f "$HOME/.local/bin/jupyter-lab")")
export HOME="$room" PYTHONNOUSERSITE=1 PYTHONSAFEPATH=1
printf '%s\n' 'Downloads: Ubuntu selects signed packages at plan time. uv chooses the Python 3.12 release and what JupyterLab and Matplotlib need during setup.'
printf 'item,units\nTea,6\nCoffee,17\nTea,19\n' > sales.csv
duckdb -init /dev/null -csv :memory: -c "SELECT item, sum(units) AS units FROM 'sales.csv' GROUP BY item ORDER BY item" > table.csv
cat table.csv
"$lab/python" -I - <<'PY'
from nbclient import NotebookClient
from nbformat import write
from nbformat.v4 import new_code_cell, new_notebook

cell = new_code_cell('''import csv
from IPython.display import Image, display
import matplotlib
matplotlib.use("agg")
from matplotlib import pyplot

with open("table.csv") as table:
    rows = list(csv.DictReader(table))
units = [int(row["units"]) for row in rows]
figure, axes = pyplot.subplots(figsize=(6, 3), layout="constrained")
bars = axes.barh([row["item"] for row in rows], units, color="#087868")
axes.bar_label(bars, padding=4)
axes.invert_yaxis()
axes.set_title("Units sold", loc="left")
axes.spines[["top", "right"]].set_visible(False)
figure.savefig("chart.png", dpi=150)
display(Image("chart.png"))
sum(units)''')
book = new_notebook(cells=[cell])
NotebookClient(book, kernel_name="python3").execute()
if book.cells[0].outputs[-1].data["text/plain"] != "42":
    raise RuntimeError("The kernel returned an unexpected total")
write(book, "sales.ipynb")
PY
test -s chart.png
printf '%s\n' 'Open chart.png and sales.ipynb in ~/work/sample.'
