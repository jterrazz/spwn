set -eu
umask 077
mkdir -p "$HOME/work/sample"
cd "$HOME/work/sample"
# invariant: the tools of a sample are given a home of their own, so no setting or startup file of the person's is read.
room=$(mktemp -d /tmp/job-sample.XXXXXX)
trap 'rm -rf -- "$room"' EXIT
export HOME="$room" GIT_CONFIG_NOSYSTEM=1
git() { command git -c core.hooksPath=/dev/null "$@"; }
printf '%s\n' 'Downloads: Ubuntu selects signed packages at plan time. The browser archive uses a locally pinned hash.'
mkdir -p basket
cd basket
git init -q
printf '%s\n' 'int total(int price, int count) { return price + count; }' > total.c
printf '%s\n' 'int total(int, int);' 'int main(void) { return total(6, 7) != 42; }' > test.c
git add total.c test.c
git -c user.email=sample@example.invalid -c user.name=Sample commit --allow-empty -qm 'Test a basket of seven items'
gcc -Wall -Werror total.c test.c -o test
if ./test; then exit 1; else test "$?" = 1; fi
printf '%s\n' 'Test failed as expected. Seven items at 6 should cost 42.'
sed -i 's/price + count/price * count/' total.c
gcc -Wall -Werror total.c test.c -o test
./test
git diff --check
git diff -- total.c > ../change.diff
test "$(git diff --numstat)" = "$(printf '1\t1\ttotal.c')"
grep -Fxq '+int total(int price, int count) { return price * count; }' ../change.diff
cat ../change.diff
printf '%s\n' 'Review passed. Only the calculation changed. The test now passes at 42.' | tee ../review.txt
