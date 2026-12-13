// value: the template of each shell's completion, written by `make generate` from the files of completion/.
export const bash = [
    '{{.Function}}() {\n  local word offered=\n  local -a typed=()\n  for word in "',
    '{COMP_WORDS[@]:1:COMP_CWORD-1}"; do [[ ',
    'word == -* ]] || typed+=("',
    'word"); done\n  case "',
    "{typed[*]}\" in\n{{- range .Commands}}\n    '{{.Typed}}'|'{{.Typed}} '*) offered='{{.Offered}}' ;;\n{{- end}}\n{{- range .Nouns}}\n    '{{.Typed}}') offered='{{.Offered}}' ;;\n{{- end}}\n  esac\n  COMPREPLY=(",
    '(compgen -W "',
    'offered" -- "',
    '{COMP_WORDS[COMP_CWORD]}"))\n}\ncomplete -o default -F {{.Function}} {{.Program}}\n',
].join('$');
export const fish = [
    "function {{.Function}}\n  set -l typed\n  for word in (commandline -opc)[2..-1]\n    string match -q -- '-*' ",
    'word; or set -a typed ',
    "word\n  end\n  string join ' ' ",
    'typed\nend\ncomplete -c {{.Program}} -f\n{{- range .Commands}}\ncomplete -c {{',
    '.Program}} -n \'string match -q -r -- "^{{.Typed}}( |\\',
    ')" "',
    '({{',
    ".Function}})\"' -a '{{.Offered}}'\n{{- end}}\n{{- range .Nouns}}\ncomplete -c {{",
    '.Program}} -n \'test "',
    '({{',
    '.Function}})" = "{{.Typed}}"\' -a \'{{.Offered}}\'\n{{- end}}\n',
].join('$');
export const zsh = [
    '#compdef {{.Program}}\n(( ',
    '{+functions[compdef]} )) || { autoload -Uz compinit && compinit }\n{{.Function}}() {\n  local word offered=\n  local -a typed\n  for word in "',
    '{(@)words[2,CURRENT-1]}"; do [[ ',
    'word == -* ]] || typed+=("',
    'word"); done\n  case "',
    "{typed[*]}\" in\n{{- range .Commands}}\n    '{{.Typed}}'|'{{.Typed}} '*) offered='{{.Offered}}' ;;\n{{- end}}\n{{- range .Nouns}}\n    '{{.Typed}}') offered='{{.Offered}}' ;;\n{{- end}}\n  esac\n  compadd -- ",
    '{=offered}\n}\ncompdef {{.Function}} {{.Program}}\n',
].join('$');
