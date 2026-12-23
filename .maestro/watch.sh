#!/bin/bash
# Records the phone while a walk runs, so a phone that dies still leaves a trace.
mkdir -p shots/watch
adb logcat > logcat.txt 2>&1 &
for i in $(seq 1 60); do
  {
    date +%T
    free -m | sed -n 2p
    ps -eo rss,pcpu,comm | grep -i qemu
    timeout 5 adb shell dumpsys meminfo com.buildom.app 2>&1 | grep -E 'TOTAL PSS|Graphics|GL mtrack|Views|Unknown' | head -6
  } >> shots/watch/host.txt
  timeout 5 adb exec-out screencap -p > "shots/watch/$(printf %02d "$i").png" 2>/dev/null
  sleep 1
done
