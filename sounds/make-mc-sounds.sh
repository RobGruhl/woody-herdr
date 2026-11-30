#!/usr/bin/env bash
# Usage: bash sounds/make-mc-sounds.sh
#
# Synthesises two Minecraft-inspired alert sounds with ffmpeg:
#   mc-xp.mp3          bright two-note crystalline XP-orb chime (agent done)
#   mc-noteblock.mp3   warm wooden/marimba note-block double-ping (agent needs you)
#
# Add to ~/.config/herdr-app/settings.json:
#   "sounds": { "enabled": true, "blocked": "sounds/mc-noteblock.mp3", "done": "sounds/mc-xp.mp3" }
set -euo pipefail
cd "$(dirname "$0")"

# Bright crystalline ascending two-note XP chime (C6 -> G6 with shimmer overtone).
xp='(1-exp(-450*t))*(0.55*sin(2*PI*1046.5*t)*exp(-10*t)+0.25*sin(2*PI*2093*t)*exp(-14*t))*gte(t,0)+(1-exp(-450*(t-0.11)))*(0.60*sin(2*PI*1568*t)*exp(-7*max(t-0.11,0))+0.25*sin(2*PI*3136*t)*exp(-11*max(t-0.11,0)))*gte(t,0.11)'
ffmpeg -v error -y -f lavfi -i "aevalsrc='${xp}':d=0.85:s=44100" -af "afade=t=out:st=0.65:d=0.2,volume=-8dB" -c:a libmp3lame -q:a 3 mc-xp.mp3

# Crisp two-hit harp/note-block alert (E5 -> B5).
note() { echo "(1-exp(-600*max($1,0)))*(0.70*sin(2*PI*$2*($1))+0.28*sin(2*PI*($2*2)*($1))*exp(-14*max($1,0))+0.10*sin(2*PI*($2*3)*($1))*exp(-22*max($1,0)))*exp(-9*max($1,0))*gte($1,0)"; }
ffmpeg -v error -y -f lavfi -i "aevalsrc='$(note t 659.25)+$(note 't-0.14' 987.77)':d=0.75:s=44100" -af "afade=t=out:st=0.55:d=0.2,volume=-7dB" -c:a libmp3lame -q:a 3 mc-noteblock.mp3
echo "wrote sounds/mc-xp.mp3 and sounds/mc-noteblock.mp3"
