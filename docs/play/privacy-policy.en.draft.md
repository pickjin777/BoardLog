# Privacy policy (English draft)

Written 2026-12-05. Not published. Legal sufficiency has not been checked (TBD-005). This is a draft for a lawyer to review before it is posted. It is not a final policy.

This English text follows the Korean draft in [privacy-policy.draft.md](privacy-policy.draft.md) and the in-app notice in `src/components/PrivacyNoticeModal.tsx`. A separate Korean terms document was not in the repository; terms are in [terms.en.draft.md](terms.en.draft.md).

Scope matched to this repository: the screen theme is the navy treasure chest (base color `#0E1628`). The package offered on Play does not include AdMob or Play Billing (D-048). The shell is Capacitor and the application id is `com.pickjin.boardlog`. The website from the same repository is described with the app. The two do not share a store.

- Developer name: Sangdu Jin (진상두)
- Contact email: pickjin777@gmail.com
- Public page: https://board-log.vercel.app/privacy
- This address is served by the web build. It answers only after that build is merged and deployed.

When a public page exists, Play Console and the app should link to that page as a normal web page. A PDF, a login wall, or a region block does not meet the store requirement.

Support is offered in Korean and English only. Screens in other languages are for reference. Replies are sent only in Korean or English.

## Who processes the data

Sangdu Jin (진상두) provides BoardLog. Contact is pickjin777@gmail.com. Deletion on the device is described below. A deletion request can also be sent to that email.

BoardLog keeps a board-game collection and a play log on the device. The notes below describe what the code in this repository does. Cloud backup is designed and not built. The shipping package does not show ads and does not start in-app purchases.

## What stays on the device

Games, play records, the names of people you played with, scores, places, notes, and photos are stored in IndexedDB (`board_log_db_v1`) on that device. If IndexedDB cannot be used, the same content is stored in `localStorage` under `boardlog_games_*` and `boardlog_plays_*`. That path does not upload the log to a BoardLog server.

On the web (`https://board-log.vercel.app`) the data stays in that browser. The Android app is a Capacitor WebView whose origin is `https://localhost`. Records in the app stay inside the app. They do not sync with the website in Chrome on the same phone. Moving to another device means moving a JSON backup file yourself.

If you create an account, the email, nickname, and password stay on that device. The password is hashed with PBKDF2-SHA256 and 210000 iterations. There is no server account. If you do not create an account, you record as the guest on that device.

After the app has been opened once, a later visit with no network may show the last downloaded shell (HTML, script, icons) from a service worker. That cache does not include `/api` responses or game and play data.

## When a photo leaves the device (third-party processing)

Photo recognition sends a photo only when photo recognition is on in settings, you have read the notice and checked the box yourself and pressed agree, and the age stored on the device is 14 or older. The box is not pre-checked. Consent is remembered on this device and can be withdrawn in settings. Turning photo recognition off stops that network request. People under 14, and anyone who has not chosen an age, never start this request.

When those conditions are met, one chosen photo is reduced on the device (long edge at most 1600 pixels, JPEG) and redrawn on a canvas, so location and other EXIF data are not sent along. If the server environment variable `GEMINI_API_KEY` is set, the photo is POSTed to `/api/scan-games` and the Vercel function passes it to Google Gemini. If that key is missing, the device sends the photo directly to Google Gemini with the key the person saved on the device. That key is not sent to the BoardLog server and is not written into a backup file. If neither key is available, no photo is sent. One photo may contain several games. The Gemini API terms require age 18 or older. The function in this repository does not write the image to a database. The failure screen does not show Gemini's raw text or the model list; that stays in the server log on the server path. Whether Vercel keeps request logs, and how long Google keeps the photo, cannot be confirmed from this code alone. Unverified.

Google Gemini is a third-party processor for that request. The purpose is to read the game name on the box. BoardLog does not sell the photo and does not store it.

## Ads and payments

The shipping package dated with D-048 does not include the ads SDK or Play Billing. Unless `boardlog.monetization` in `android/gradle.properties` is `true`, the AdMob and Play Billing JavaScript and native plugins are omitted, and the manifest drops `AD_ID` and `com.android.vending.BILLING`. That package does not show ads, does not start a payment, and does not read an advertising id.

If that flag is turned back on, this section and the data-safety draft must be updated the same day. Sample ad ids and product ids remain in the repository and are not put in the shipping package.

## Usage statistics

Visit trends on the website use Vercel Web Analytics. The script is not added on a local address (localhost and similar). The Android WebView origin is `https://localhost`, so the app does not send this statistic. The page address is sent without the `#` fragment. A shared play lives in that fragment, so it is not part of the statistics address. The in-app notice says this statistic does not use cookies. Whether Vercel also stores country, device, and referrer is outside this repository. Unverified.

Google Analytics loads only when a measurement id (`G-` plus letters and digits) is built in. What is sent then is the page address without the fragment, and feature-use counts on an allowlist. Game names, people's names, places, scores, photos, and share-link contents are rejected because they are not on the list. Ad signals and ad personalization signals are turned off. If a measurement id is added later, this paragraph has to be reflected in the public policy.

## Share links

A shared play puts its contents after `#play=` in the address. The fragment is not included in the request the browser sends to the server. The recipient can see the game name, date, time, place, the names and scores of the people who played, and the sender's name. Photos, the star rating, and the written note are not in the link. The sender chooses the recipient.

## Retention and deletion

Games and records on the device stay until you delete the item or clear the browser or app storage. Games and plays can be deleted one by one in the app. Confirming on My page deletes that account's games, plays, and sign-in details from that device in one step. Other accounts on the same device remain. There is no server account, so there is no user record to delete on a server. A JSON backup stays wherever you saved it. BoardLog does not collect that file.

How long Google keeps an image sent for photo recognition is unverified. The retention period for Vercel statistics is unverified.

Because an account can be created, store policy asks for a way to delete the account and related data both inside the app and at a web address outside the app. In-app deletion is on My page. A draft page is at `public/account-deletion/index.html`. A public HTTPS address does not exist yet. Do not publish this draft before that address is chosen. On the web you can clear the site's data. On Android you can clear BoardLog's storage in system settings or uninstall the app.

The public contact for a deletion request is pickjin777@gmail.com. The developer is Sangdu Jin (진상두).

## Other parties

No code sells the play log.

| Recipient | When | What |
|---|---|---|
| Google Gemini | Photo recognition is on and you send a photo | The reduced box photo and an instruction to read the name. Third-party processing. |
| Vercel | A visit to the website that is not a local address. The Android app is localhost and does not send this. | Visit trends. Page address without the fragment. |
| Google Analytics | Only when a measurement id is built in | The allowed items under "Usage statistics" |

Which country those servers are in is unverified.

## Children

No feature aimed at a specific age was found in the code. Whether that meets children's privacy law is unverified.

## Changes

This document is a draft. Its public page is https://board-log.vercel.app/privacy, which answers only after this build is merged and deployed. A later change should be dated on that page. Contact is pickjin777@gmail.com.
