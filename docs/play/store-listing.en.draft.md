# Play Store listing (English draft)

Written 2026-12-05. Not pasted into Play Console. Not a final listing. It follows the Korean draft in [store-listing.draft.md](store-listing.draft.md) and the behavior in this branch. Unverified counts, ranks, and user numbers are left out.

The screen is the navy treasure chest (base color `#0E1628`). The package offered on Play has no ads and no in-app purchases (D-048). The application id is `com.pickjin.boardlog`.

Support is offered in Korean and English only.

## Developer and contact

Sangdu Jin (진상두)

pickjin777@gmail.com

Privacy policy: https://board-log.vercel.app/privacy
Terms: https://board-log.vercel.app/terms
Account deletion: https://board-log.vercel.app/account-deletion

These addresses are served by the web build. They answer only after that build is merged and deployed. Replies are in Korean or English only.

## Title

`BoardLog`

Characters: 8. Console limit: 30.

The Korean listing keeps the store name as `보드로그` and does not put a spaced "Board Log" in the title. This English draft uses the single word already shown as the small header mark. The owner picks the final name.

## Short description

Limit 80 characters. The count below is Python `len` of the code points, without a trailing newline.

```
Keep your board game shelf and play log on this device.
```

Characters: 55.

## Full description

Limit 4000 characters. Only the block below is the console body.

```
BoardLog keeps the board games you own and the plays you log on this device. The first screen opens a treasure chest.

Collection
Add a name, player count, play time, weight, genre, where you keep it, condition, and purchase notes. Pick a game from the list built into the app, or type one that is not on the list.

Plays
Save the date, start and end, place, the names and scores of the people who played, your result, a short note, and photos. Open a game to see its past plays. A play saved only under a name, without a link, is shown with that game when the name matches one game.

Sharing
Send a play link and the other person can add that play on their own device. The link includes the game name, date, place, and the names and scores. Photos and the written note are not in the link.
You can copy a shelf list into a messenger. You can save or print the shelf as a PDF.
On My page you can back up to a JSON file and restore from that file.

Storage
Games, plays, photos, and the email and password of an account you create stay on this device. On the web they stay in that browser. In the Android app they stay inside the app. The two do not sync. To see them on another device, move the JSON backup yourself. Changing devices or clearing the app or browser data can erase the log.

Reading a name from a photo
Only when photo recognition is turned on for the server does a box photo you choose get a name read from it. When it is off, the app says it is not ready and the photo is not sent. You can still pick a photo and type the name.

Ads and payments
The version offered on Play has no ads and no in-app purchases.

Support
Support is offered in Korean and English only.
```

## Category suggestion

Suggestion: Productivity.

Reason: BoardLog is a shelf and a log, not a game you play after install. A Games category can be read as something you play immediately.

Alternative: Lifestyle, if the hobby record should lead.

This was not selected in the console. The current category names should be checked there again. Unverified.

## Screenshot candidates

Phone screenshots need at least 2. These screens already exist. Do not use a test account, a toast, developer tools, or a "not ready" notice as the store source. This repository does not contain cropped store images.

| Order | Screen | Why it helps |
|---|---|---|
| 1 | Home, with recent plays | The first view of the log |
| 2 | My games, with cards | The shelf |
| 3 | Game detail, past plays | One game's history |
| 4 | One play, or the form | People, scores, result |
| 5 | JSON backup on My page | Matches the on-device explanation |

A 1024×500 feature graphic is not in the repo. The owner chooses the layout.

## Left out on purpose

- Automatic sync across devices.
- Photo recognition always on, or always correct.
- Editing records offline as a guarantee. The service worker only tries to show the last opened shell.
- User counts, star ratings, a price, or the word "free". The full description says only that this package has no ads and no in-app purchases.
- If ads or payments are turned back on, rewrite this text the same day.
