#!/usr/bin/env bash
# Checks the phone side of push notifications without a real Firebase project:
# saved settings start Firebase while the app is closed, a notification handed
# over the way Google Play services does it is shown, and tapping it opens the
# right screen. Fetching a token and sending through Google are not covered.
set -euo pipefail
APP=com.buildom.app
maestro test --test-output-dir shots .maestro/push-login.yaml

adb root
adb wait-for-device
adb shell pm grant $APP android.permission.POST_NOTIFICATIONS
cat > buildom.push.xml <<'XML'
<?xml version='1.0' encoding='utf-8' standalone='yes' ?>
<map>
    <string name="projectId">buildom-check</string>
    <string name="appId">1:123456789012:android:0123456789abcdef</string>
    <string name="apiKey">not-a-real-key</string>
    <string name="senderId">123456789012</string>
</map>
XML
DIR=/data/data/$APP/shared_prefs
adb shell am force-stop $APP
adb push buildom.push.xml $DIR/buildom.push.xml
adb shell "chown \$(stat -c %u:%g $DIR) $DIR/buildom.push.xml; chmod 660 $DIR/buildom.push.xml; restorecon $DIR/buildom.push.xml"

# Open once so Android no longer treats the app as force-stopped, then close it like Android does.
adb logcat -c
adb shell monkey -p $APP -c android.intent.category.LAUNCHER 1 > /dev/null
sleep 12
adb shell input keyevent KEYCODE_HOME
sleep 3
adb shell am kill $APP
sleep 2
if adb shell pidof $APP; then echo 'The app is still running'; exit 1; fi

adb shell "am broadcast -a com.google.android.c2dm.intent.RECEIVE \
  -n $APP/com.google.firebase.iid.FirebaseInstanceIdReceiver \
  --es from 123456789012 --es google.message_id check-1 \
  --es gcm.n.e 1 --es gcm.n.title 'Buildom push check' --es gcm.n.body 'Tap to open' \
  --es gcm.n.android_channel_id default \
  --es entityType Complaint --es entityId check"
sleep 8
adb shell cmd statusbar expand-notifications
maestro test --test-output-dir shots .maestro/push-open.yaml
adb logcat -d | grep -E 'BuildomPush|FirebaseApp' || true
if adb logcat -d | grep -q 'Firebase did not start'; then exit 1; fi
