set -eu
umask 077
mkdir -p "$HOME/work/sample"
cd "$HOME/work/sample"
# invariant: the tools of a sample are given a home of their own, so no setting or startup file of the person's is read.
room=$(mktemp -d /tmp/job-sample.XXXXXX)
trap 'rm -rf -- "$room"' EXIT
rm -f frames.txt preview.mp4 doctor.json
export PATH="$PATH:$HOME/.local/bin"
printf '%s\n' 'Downloads: Ubuntu selects signed packages at plan time. npm chooses what HyperFrames needs during setup. The browser archive uses a locally pinned hash.'
mkdir -p example
cp -R "$HOME/.local/share/job-sample/example/." example/
export HOME="$room" JOB_ROOM="$room"
# value: a clip of three seconds of open water, made by FFmpeg. The edit keeps one second and a quarter from the middle.
ffmpeg -v error -y -f lavfi -i "color=black:s=480x270:r=24:d=3,format=rgb24,geq=\
r='if(lt(Y,96),92+Y,24+14*sin(X/21+5*T+Y/3)+110*exp(-pow((X-330)/40,2))*(1+sin(Y/2+9*T))/2)':\
g='if(lt(Y,96),160+Y/2,96+22*sin(X/21+5*T+Y/3)+90*exp(-pow((X-330)/40,2))*(1+sin(Y/2+9*T))/2)':\
b='if(lt(Y,96),214+Y/6,138+26*sin(X/21+5*T+Y/3)+50*exp(-pow((X-330)/40,2))*(1+sin(Y/2+9*T))/2)',scale=960:540,format=yuv420p" -c:v libx264 -g 1 example/water.mp4
test -s example/water.mp4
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
