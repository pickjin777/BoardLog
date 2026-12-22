# Android App Links (`assetlinks.json`)

`public/.well-known/assetlinks.json` is the Digital Asset Links file for `com.pickjin.boardlog`.
The checked-in fingerprints are placeholders. Do not put a keystore, private key, or password here.

Replace the two `sha256_cert_fingerprints` values before expecting `/share` links to open the installed app:

1. Debug (local APK):
   `keytool -list -v -keystore ~/.android/debug.keystore -alias androiddebugkey -storepass android -keypass android`
2. Play app signing (release): Play Console → App integrity → App signing key certificate → SHA-256.

Use the colon-separated hex exactly as `keytool` or Play Console prints it.
Until those values are real, `boardlog://share` and the in-page "앱에서 열기" button still work; verified https App Links do not.
