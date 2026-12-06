# Game Night

## Update the existing website

1. In Firebase, go to **Realtime Database → Rules** and publish the included `game-night-online.rules.json`. Keep anonymous sign-in enabled. If you have added your own rules since the previous release, merge those rules into the new file.
2. In the folder GitHub Pages publishes, upload the top-level `index.html` alongside the `game-night-host`, `online` and `games` folders. Preserve the folder names. The rules file goes in Firebase. The optional `maintenance` folder is a server deployment and can be kept out of GitHub Pages.
3. Open **Play online → Host**, select a room format, and create the room. The lobby shows the join code and an invite link. Custom codes accept 4–10 English letters or digits, with case ignored. Codes become available again when the room is deleted.

## Host a room

- **Regular Game Night** opens the game picker. Start games one at a time in the same room.
- **Mystery Night** has a lobby for choosing and reordering the whole lineup, entering the story and setting roles. **Start mystery** sends each player to a separate story and private role screen. Use **Open game lineup** once everyone has read their role. Enter the evidence before each round, mark the successful secret tasks and close the round to reveal the surviving evidence. Skip any unused lineup entries before opening the final vote.
- You can supply English, Simplified Chinese or both for stories, evidence and text prompts. A player sees the version for their language if it is available. The host and TV show both versions when supplied.
- **Lost in Translation** deals prompts privately to the selected or random clue-giver. Other players call out guesses. The host advances the cards and scores correct answers.
- **Codenames** uses each team’s top nominee by default. Players can nominate a teammate from their profile between games. The host can choose any eligible player or randomise the clue-giver.
- Every game from the offline catalogue is available. Table games open the existing game controls inside the host page. Use the publish controls for text that should appear on phones and the TV, and the private prompt controls for one player’s card. The host’s offline controls and their hidden answers stay off the TV page.
- Keep the host tab open while players are taking game actions. Each room shares players, teams and scores across rounds.

## On a phone

Choose English or Simplified Chinese and an appearance preset when joining or later from **Profile**. Presets include **Forge Hardware Finishes**. Custom colours apply immediately and are saved on the current device. Uploaded pictures are centre-cropped and compressed locally before the small avatar is sent to the room.

**Rules** remains available throughout the night. **Evidence** includes all publicly recovered clues for every player. **My Notes** stays on the current browser through a refresh and can still be opened from the session-ended screen. Personal notes are never sent to Firebase.

## End a room

On the host page, choose **End room** and confirm. This removes the room and guest list in one operation, including scores, secret cards, room profile photos and other game data. Connected players see the session-ended screen. Device-local preferences and personal notes can still be read on the device.

### Optional automatic cleanup

The host’s End room button works with the website and rules alone. To also purge rooms unused for 48 hours, the included `maintenance` folder contains an optional scheduled Cloud Function for the Firebase project’s default Realtime Database. It uses the room’s last-activity timestamp, which this release sets when hosts create or update rooms. The job runs every three hours.

Deploy the optional job only if the Firebase project supports scheduled Cloud Functions. Install dependencies with `npm install --prefix functions` from the `maintenance` directory, then run `firebase deploy --only functions:purgeIdleGameNightRooms --project YOUR_PROJECT_ID` there. Deploying the website and database rules alone does not enable the scheduler.
