#!/bin/sh
set -e
export DISPLAY=:99
Xvfb :99 -screen 0 1280x1024x24 -nolisten tcp &
sleep 1
pnpm scad serve
pid=$(node -e "console.log(JSON.parse(require('fs').readFileSync(process.env.SCAD_WORKSPACE+'/.server.json','utf8')).pid)")
tail -n +1 -F "$SCAD_WORKSPACE/.server.log" &
while kill -0 "$pid" 2>/dev/null; do sleep 2; done
