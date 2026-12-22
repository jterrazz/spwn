set -eu
dir="$HOME/.oh-my-zsh"
entry="$dir/oh-my-zsh.sh"
if [ -f "$entry" ] && [ -s "$entry" ]; then
    exit 0
fi
if { [ -e "$dir" ] || [ -L "$dir" ]; } && { [ ! -d "$dir" ] || [ -n "$(ls -A "$dir")" ]; }; then
    echo "ohmyzsh: $dir is there without oh-my-zsh.sh: move it aside, then plan again" >&2
    exit 1
fi
git clone --depth 1 https://github.com/ohmyzsh/ohmyzsh.git "$HOME/.oh-my-zsh"
