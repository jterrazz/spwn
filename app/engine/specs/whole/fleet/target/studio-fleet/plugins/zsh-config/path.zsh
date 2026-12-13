for spwn_path in "$HOME/.cargo/bin" "$HOME/.bun/bin" "$HOME/.local/share/mise/shims" "$HOME/.local/bin"; do
    path=("$spwn_path" ${path:#$spwn_path})
done
unset spwn_path
export PATH
