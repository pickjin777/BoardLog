# Terms of use (English draft)

Written 2026-12-05. Not published. Not reviewed by a lawyer. This is not a final agreement.

A separate Korean terms document was not in the repository. This English draft is based on the Korean privacy draft ([privacy-policy.draft.md](privacy-policy.draft.md)), the in-app notice, the account-deletion page (`public/account-deletion/index.html`), and the Korean store listing ([store-listing.draft.md](store-listing.draft.md)). The same points are shown in the app from the locale files. Korean readers see the Korean in-app text. English readers see this meaning. German in-app text is a machine draft and is not these terms.

Support is offered in Korean and English only.

Developer: Sangdu Jin (진상두). Contact and deletion email: pickjin777@gmail.com. Public page: https://board-log.vercel.app/terms. It answers only after this build is merged and deployed.

## The service

BoardLog is an app for keeping a board-game collection and a play log on the device you are using. It is not a game you play inside the app. The website and the Android app (package `com.pickjin.boardlog`) do not sync with each other.

## Your records

Games, play records, names, scores, places, notes, and photos stay on that device. Creating an account stores the email, nickname, and a password hash on that device. There is no server account. You can export a JSON backup and restore it on a device you control. You can delete items in the app, and you can delete the account's games, plays, and sign-in details from My page. Clearing site data or uninstalling the app also removes what was stored there. A backup file you already saved is yours to delete. BoardLog does not take it back.

## Photos and Gemini

Photo recognition is off the network until you choose 14 or older, turn it on, and agree. A photo you then send is reduced on the device. If `GEMINI_API_KEY` is set on the server, the photo goes to Google Gemini through `/api/scan-games`. If it is not, the photo goes directly to Google Gemini with the key saved on this device. That key is not sent to the BoardLog server and is not written into a backup file. BoardLog does not store the photo. Gemini's processing is third-party processing. The Gemini API terms require age 18 or older.

## Ads and payments

The package offered on Play has no ads and no in-app purchases.

## Sharing

A share link contains the game, date, time, place, and the names and scores of the people who played. It does not contain photos or the written note. You choose who receives it. Do not send a link to someone who should not see those names and scores.

## Statistics

The website may count visits with Vercel Web Analytics. Google Analytics is used only when a measurement id is built into that version. Names, places, scores, photos, and share-link contents are not sent as statistics.

## Acceptable use

Do not use BoardLog to break the law, to upload a photo you do not have the right to send, or to put someone else's personal data into a share link carelessly. The built-in game list is a convenience. Names in it are not a promise that a title is complete or official.

## Availability

The app can fail, and a device or browser can delete local data. Keep a JSON backup if the log matters. There is no cloud copy in this build.

## Contact

Questions and deletion requests: pickjin777@gmail.com. The developer is Sangdu Jin (진상두). Deletion is also available in the app and in the device's own storage settings. Replies are in Korean or English only.

## Changes and status

This is a draft for legal review. Its public page is https://board-log.vercel.app/terms, which answers only after this build is merged and deployed. Contact is pickjin777@gmail.com.
