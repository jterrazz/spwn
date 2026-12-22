set -eu
umask 077
mkdir -p "$HOME/work/sample"
cd "$HOME/work/sample"
export PATH="$HOME/.local/bin:$PATH"
printf '%s\n' 'Downloads: Ubuntu selects signed packages at plan time. uv chooses the Python 3.12 release and what JupyterLab needs during setup.'
printf 'item,units\nTea,6\nCoffee,17\nTea,19\n' > sales.csv
duckdb -init /dev/null -csv :memory: -c "SELECT item, sum(units) AS units FROM 'sales.csv' GROUP BY item ORDER BY item" > table.csv
cat table.csv
"$(dirname "$(readlink -f "$HOME/.local/bin/jupyter-lab")")/python" - <<'PY'
from nbclient import NotebookClient
from nbformat import write
from nbformat.v4 import new_code_cell, new_notebook

cell = new_code_cell('''import csv
from pathlib import Path
from html import escape
with open("table.csv") as table:
    rows = list(csv.DictReader(table))
bars = []
for i, row in enumerate(rows):
    value = int(row["units"])
    y = 55 + i * 44
    bars.append(f'<text x="12" y="{y+17}">{escape(row["item"])}</text>')
    bars.append(f'<rect x="90" y="{y}" width="{value*10}" height="24" fill="#087868"/>')
    bars.append(f'<text x="{100+value*10}" y="{y+17}">{value}</text>')
Path("chart.svg").write_text('<svg xmlns="http://www.w3.org/2000/svg" width="400" height="150"><rect width="100%" height="100%" fill="white"/><text x="12" y="28">Units sold</text>' + "".join(bars) + "</svg>")
sum(int(row["units"]) for row in rows)''')
book = new_notebook(cells=[cell])
NotebookClient(book, kernel_name="python3").execute()
if book.cells[0].outputs[0].data["text/plain"] != "42":
    raise RuntimeError("The kernel returned an unexpected total")
write(book, "sales.ipynb")
PY
test -s chart.svg
printf '%s\n' 'Open chart.svg and sales.ipynb in ~/work/sample.'
