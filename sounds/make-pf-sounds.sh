#!/usr/bin/env bash
# Usage: bash sounds/make-pf-sounds.sh
#
# Synthesises tactile 3D-printed factory sounds with ffmpeg:
#   pf-clack.mp3    crisp matte PLA plastic click-clack (grab / drop crate)
#   pf-done.mp3     pleasant dual-tone industrial completion chime (agent done)
#   pf-alert.mp3    distinct two-pulse workshop attention chime (agent needs you)
set -euo pipefail
cd "$(dirname "$0")"

# Short crisp hollow PLA plastic snap-click
clack='(0.7*sin(2*PI*540*t)+0.45*sin(2*PI*1280*t)+0.35*(random(0)*2-1)*exp(-180*t))*exp(-65*t)'
ffmpeg -v error -y -f lavfi -i "aevalsrc='${clack}':d=0.14:s=44100" -af "lowpass=f=3600,volume=-6dB" -c:a libmp3lame -q:a 3 pf-clack.mp3

# Clean industrial dual chime (F5 -> C6)
done_snd='(1-exp(-500*t))*(0.55*sin(2*PI*698.46*t)*exp(-7*t)+0.22*sin(2*PI*1396.9*t)*exp(-11*t))+(1-exp(-500*max(t-0.13,0)))*(0.60*sin(2*PI*1046.5*t)*exp(-6*max(t-0.13,0))+0.20*sin(2*PI*2093*t)*exp(-10*max(t-0.13,0)))*gte(t,0.13)'
ffmpeg -v error -y -f lavfi -i "aevalsrc='${done_snd}':d=0.9:s=44100" -af "afade=t=out:st=0.7:d=0.2,volume=-8dB" -c:a libmp3lame -q:a 3 pf-done.mp3

# Two-pulse warm amber workshop attention ping (A4 -> A4)
pulse() { echo "(1-exp(-500*max($1,0)))*(0.65*sin(2*PI*440*($1))+0.25*sin(2*PI*880*($1)))*exp(-12*max($1,0))*gte($1,0)"; }
ffmpeg -v error -y -f lavfi -i "aevalsrc='$(pulse t)+0.9*$(pulse 't-0.20')':d=0.75:s=44100" -af "afade=t=out:st=0.55:d=0.2,volume=-8dB" -c:a libmp3lame -q:a 3 pf-alert.mp3

echo "wrote sounds/pf-clack.mp3, sounds/pf-done.mp3, sounds/pf-alert.mp3"
