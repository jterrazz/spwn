set -eu
umask 077
cd "$HOME/work/sample"
rm -f frames.txt preview.mp4 doctor.json
export PATH="$HOME/.local/bin:$PATH"
printf '%s\n' 'Downloads: Ubuntu selects signed packages at plan time. npm resolves HyperFrames dependencies during setup. The browser hash is pinned locally.'
hyperframes telemetry status --json > telemetry.json
jq -e '.enabled == false' telemetry.json
hyperframes doctor --json > doctor.json
jq -e '.ok == true' doctor.json
hyperframes render example --output preview.mp4 --fps 24 --workers 1
ffmpeg -v error -xerror -i preview.mp4 -map 0:v:0 -f null -
frames=$(ffprobe -v error -select_streams v:0 -count_frames -show_entries stream=nb_read_frames -of csv=p=0 preview.mp4)
test "$frames" = 96
printf 'decoded:%s:complete\n' "$frames" > frames.txt
cat frames.txt
