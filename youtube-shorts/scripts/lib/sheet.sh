#!/bin/sh
# sheet.sh uit.jpg hoogte beeld1 beeld2 ... : plakt beelden naast elkaar
out=$1; h=$2; shift 2; in=""; f=""; n=0
for i in "$@"; do in="$in -i $i"; f="$f[$n:v]scale=-2:$h[v$n];"; l="$l[v$n]"; n=$((n+1)); done
ffmpeg -loglevel error -y $in -filter_complex "$f${l}hstack=inputs=$n" -q:v 3 $out
