export ZSH="$HOME/.oh-my-zsh"
ZSH_THEME=""
plugins=(git)
[[ -r "$ZSH/oh-my-zsh.sh" ]] && source "$ZSH/oh-my-zsh.sh"

if command -v starship &>/dev/null; then
    export STARSHIP_CONFIG="$HOME/.config/starship.toml"
    eval "$(starship init zsh)"
else
    PROMPT="%(?:%{$fg_bold[blue]%}~ :%{$fg_bold[red]%}~ ) %{$fg[cyan]%}%c%{$reset_color%} "
fi

if command -v zoxide &>/dev/null; then
    eval "$(zoxide init zsh)"
fi

export LESS=-R
export MANPAGER='less -R --use-color -Dd+b -Du+g'
export LESS_TERMCAP_mb=$'\e[1;33m'
export LESS_TERMCAP_me=$'\e[0m'

zstyle ':completion:*' list-colors 'di=36:ln=35:ex=33'

export FZF_DEFAULT_OPTS="\
--color=bg+:#1c3038,bg:#10202a,hl:#d08a4a \
--color=fg:#e6e0d0,header:#d08a4a"

if [[ -o interactive && "$PWD" == "$HOME" && -d "$HOME/Charts" ]]; then
    cd "$HOME/Charts"
fi
