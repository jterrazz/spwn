set -eu
umask 077
mkdir -p "$HOME/work/sample"
cd "$HOME/work/sample"
# invariant: the tools of a sample are given a home of their own, so no setting or startup file of the person's is read.
room=$(mktemp -d /tmp/job-sample.XXXXXX)
trap 'rm -rf -- "$room"' EXIT
export HOME="$room"
printf '%s\n' 'Downloads: Ubuntu selects signed packages at plan time. The browser archive uses a locally pinned hash.'
printf 'reference,cents\n101,1200\n102,750\n103,2000\n' > statement.csv
printf 'reference,cents\n101,1200\n102,700\n104,500\n' > receipts.csv
soffice --headless --convert-to pdf --outdir . receipts.csv
pdftotext -layout receipts.pdf receipts.txt
pdftoppm -r 200 -singlefile -png receipts.pdf receipts
tesseract receipts.png scanned --psm 6
grep -q 1200 scanned.txt
awk -F, '
NR == FNR { if (FNR > 1) receipt[$1] = $2; next }
FNR == 1 { next }
{
    if (!($1 in receipt)) print $1, "missing receipt", $2
    else if ($2 != receipt[$1]) print $1, "difference", $2 - receipt[$1]
    else print $1, "matched", $2
    delete receipt[$1]
}
END { for (id in receipt) print id, "missing statement entry", receipt[id] }
' receipts.csv statement.csv > reconciliation.txt
grep -qx '101 matched 1200' reconciliation.txt
grep -qx '102 difference 50' reconciliation.txt
grep -qx '103 missing receipt 2000' reconciliation.txt
grep -qx '104 missing statement entry 500' reconciliation.txt
cat reconciliation.txt
