set -eu
cd "$HOME/work"
umask 077
export PATH="$HOME/.local/share/mise/shims:$PATH"
export HYPERFRAMES_BROWSER_PATH="$HOME/.local/bin/chromium"
export HYPERFRAMES_NO_UPDATE_CHECK=1
unset HYPERFRAMES_NO_TELEMETRY
hyperframes telemetry status --json | jq -e '.enabled == false'
export HYPERFRAMES_NO_TELEMETRY=1
hyperframes doctor --json > doctor.json
jq -e '.ok == true' doctor.json
hyperframes render example --output preview.mp4 --fps 24 --workers 1
ffprobe -v error -select_streams v:0 -count_frames -show_entries stream=codec_name,width,height,nb_read_frames -of default=noprint_wrappers=1 preview.mp4
