#!/bin/bash
set -e
cd "$(dirname "$0")"
export JAVA_HOME=$PWD/tools/jdk17
export PATH=$JAVA_HOME/bin:$PATH
BT=$PWD/tools/android-sdk/build-tools/34.0.0
JAR=$PWD/tools/android-sdk/platforms/android-34/android.jar
rm -rf build && mkdir -p build/compiled build/classes build/dex
$BT/aapt2 compile --dir app/res -o build/compiled/res.zip
$BT/aapt2 link -o build/unsigned.apk -I $JAR --manifest app/AndroidManifest.xml -A app/assets build/compiled/res.zip --min-sdk-version 24 --target-sdk-version 34
$JAVA_HOME/bin/javac -encoding UTF-8 -source 17 -target 17 -cp $JAR -d build/classes app/src/com/sinth/tv/MainActivity.java
$BT/d8 --lib $JAR --output build/dex build/classes/com/sinth/tv/*.class
cd build/dex && zip -q ../unsigned.apk classes.dex && cd ../..
$BT/zipalign -f 4 build/unsigned.apk build/aligned.apk
if [ ! -f debug.keystore ]; then $JAVA_HOME/bin/keytool -genkeypair -keystore debug.keystore -storepass android -keypass android -alias androiddebugkey -keyalg RSA -keysize 2048 -validity 10000 -dname "CN=Sinth TV Debug,O=Sinth,C=BR"; fi
$BT/apksigner sign --ks debug.keystore --ks-pass pass:android --key-pass pass:android --out sinth-tv.apk build/aligned.apk
$BT/apksigner verify --print-certs sinth-tv.apk | head -3
$BT/aapt dump badging sinth-tv.apk | head -5
ls -lh sinth-tv.apk
