# Game Night

## Update the existing website

1. In Firebase, go to **Realtime Database → Rules** and publish the included `game-night-online.rules.json` (this release adds rules for letters and the new phone games). Keep anonymous sign-in enabled. If you have added your own rules since the previous release, merge those rules into the new file.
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

## What's new in the Red & Gold release

- **Card library:** every prompt lives in `games/cards-data.js`, shared by the offline page and the online games. Lost in Translation has eight decks (sayings, poems, quotes and catchphrases, songs, movies and TV, books, kids' shows and games, people and characters) plus **All decks**. To add cards, add a line to the right deck in that file.
- **TV:** the TV link is now a full-screen show: the join code and joined players in the lobby, a title card with the rules before each game, the turn-order draw, the live game and the scores along the bottom. Press **Begin** on the host page to move from the title card to play.
- **Turn order:** every game can use a random draw (animated on the TV) or an order you tap in. Use **Next player** to move the highlight.
- **Table games on the TV:** whatever you draw on the host page appears on the TV automatically. Games with secret cards keep this off until you switch it on, and you can send the current draw to one player instead. **Answers so far** lists what's already been said, and the host page's timer shows on the TV.
- **New phone games:** Herd Mentality, Great Minds Think Alike, Who Knows Who? and Family Trivia collect answers on phones and reveal them together on the TV. Merge answers that mean the same thing, tick the scoring ones, then go to the next question. Celebrity Heads shows everyone else's identity on each phone.
- **Phones:** the bottom bar has Play, Scores, Letters, My Notes and Rules. Profile is the button at the top.
- **Secret letters:** players pass notes to one player or everyone. In **Secret letters** on the host page, choose whether letters are on, whether names are shown (players choose, always anonymous or always signed) and how many each player can send (0 is unlimited). Letters are delivered while the host page is open and are deleted with the room.

## What's new: phone games, rejoin and bubbles

- **Rejoin:** phones remember the last room. Opening the join page goes straight back in, or shows a **Rejoin** button if the room needs it. Ending the room clears it.
- **More phone games:** Blind Karaoke, Witness Sketch, Two-Letter Improv, The Prop Pitch, Hot Seat, Don't React / Tasty, The Smuggled Object, You've Got Crabs and Contact 123 now deal secret cards to phones, collect 1–5 ratings or votes on phones, and keep score. Use **Next turn** on the host page to move on.
- **Table games:** draws show on the TV automatically. Finish the Lyrics and Photo Lineup keep their cards on the host page only.
- **Player bubbles** (emoji or photo) show on the TV and phones: lobby, turn order, answer reveals and vote results.
- **Profile:** tap your bubble at the top of the phone. Bubble, language and colours, and team requests are in collapsible sections.
- **Codenames nominations** only appear when the host has Codenames selected as the next game.
- **Firebase rules:** republish `game-night-online.rules.json` for this release. Profiles are now readable by anyone with the room code so the TV can show bubbles.

## What's new: game scores, secret cards and mystery clues

- **Game score and night points:** each game keeps its own score, shown as **This game** on the TV and phones. When it ends, use **Finish game and award night points** on the host page. The winning team gets 1 night point, and if teams tie, every tied team gets the point. Use **Close this round, keep the game score going** to play another round of the same game. **Night scoring** on the host page can switch to placings (3/2/1 points); winner-only is the default. The TV announces the winner for 30 minutes.
- **Secret cards on phones:** any player with a secret word, prompt, song, role or mission sees it full screen. **Got it** closes it, **Hide** covers it until tapped, and **Pass** draws a new card when passes are allowed. **Show my secret card** reopens it.
- **Passes:** Lost in Translation, Charades and Blind Karaoke have a passes setting on the host page (none, 1, 2, 3 or unlimited; 2 by default).
- **Letter limit per game or per night:** in **Secret letters**, choose whether the limit refills after each game.
- **Mystery clues written in advance:** in the Mystery Night lineup, type each game's clues under it. They fill in the evidence when the game starts and move with the game if you reorder. Phones keep every recovered clue under **Evidence**, and the TV shows the clues recovered after each round. Untick **Show recovered clues on the TV** to turn that off.
- **Firebase rules:** republish `game-night-online.rules.json` for this release.

## What's new: guest lists, clue sheets and easier Mystery Night

- **4-digit room codes:** new rooms get a code like 4827, and phones show a number pad. Older letter codes still work through invite links.
- **Saved groups:** under **Saved groups and clue sheets** on the setup screen, paste or import a group sheet (a .txt file) and save it. Choose the group when creating a room, or name the room after it. Groups are kept in this browser only. Use **Export** to keep a copy.
- **Pick your name:** in a room made from a group, joining phones tap their real name and then choose a display name. A name that's already joined shows as taken. If someone joins as a taken name from a new phone, the host page shows **Move to new phone**, which moves their team, bubble and secret role across (between games).
- **Display names:** players change their display name any time under **Profile → Edit your name and bubble**. The host page and the mystery vote also show the real name, e.g. "The Plum (Brandon)".
- **Mystery Night setup:** 3 players can start, 1 imposter is allowed, and the detective is optional. **Roles** can be random and hidden from the host too (the default), random and shown to the host, or chosen by the host.
- **Clues from the clue sheet:** with a group's clue sheet, the clues after each game are picked automatically about whoever the imposters are, from vague to sharp. Choose 0–3 clues per game. Each secret task an imposter finishes destroys one of that game's clues. **Give a clue now** releases the next clue from the sheet or posts one you write on the spot.
- **Without a clue sheet:** write up to three clues under each game in the lineup, or none. No game waits for clues any more.
- **Secret tasks:** imposters tap **Done** on their phone. With hidden roles, the host page only shows how many tasks were reported done.
- **Firebase rules:** republish `game-night-online.rules.json` for this release.

### Clue sheet format

```
Title: Bran Fam Game Night
Guests: Brandon, Kevin, May

## Brandon
1. A vague clue that fits a few people.
4. A sharp clue.

## Brandon + Theresa
2. A decoy that fits either of them.
```

Numbers are stages: 1 vague, 2 decoy, 3 poem or tie-breaker, 4 sharp. Lines under a clue belong to it, which suits poems. Write `English || 中文` for a clue in both languages. Lines starting with `#` are notes for the host. Keep clue sheets out of the website folder: anything uploaded to GitHub Pages can be read by anyone.

## What's new: team turns and phone-scored answers

- **Charades, Telephone and Lost in Translation** have a **How teams play** setting.
  - **Teams take turns:** pick 1–5 rounds and a time per turn. Every team plays once per round, in team order, and the actor or clue-giver changes each round. After each turn, press **Start (team)’s turn**. The game ends after the last team's last turn.
  - **Whoever calls out first** (Charades and Lost in Translation): one player gives clues, everyone shouts, and you tap the team that got it. The clue-giver changes after every card. Play 10, 15 or 20 cards, or 3, 5 or 10 minutes.
- **Form a Sentence and the other word games:** players type what they said on their phone. It joins **Already said** on the TV with their name and scores a point for their team. Repeats score nothing. **Undo last answer** removes a bad one. The setting is on by default for word games and can be switched on for any table game.
- **Telephone recital scores itself:** when the last player types their retelling, it scores one point per word of the original they kept (each Chinese character counts as a word; a repeated word only counts as often as it's in the original). **Fix the score** on the host page corrects it.
- **Mystery roles stay hidden on phones:** the Play tab shows **Tap to see your mystery role**; the role, secret task and Done button are inside. Secret tasks no longer pop up full screen.
- **Word games have a "How to play" setting** (Form a Sentence, Chengyu / Saying Battle, Idiom Relay, Running Out of Words, Syllalocked In, Section, Finish the Lyrics):
  - **Call out:** anyone answers; each new answer typed on a phone scores for that player's team.
  - **Team battle:** teams answer in turn until one repeats an answer or runs out; the last team standing wins the battle (+1). Saying Battle, Idiom Relay and Running Out of Words start this way.
  - **Face-off:** one player per team answers in turn. Choose who faces off by taking turns, team nominations (phones can nominate when the game is next) or at random, and change it before each face-off. Syllalocked In starts this way.
  - Optional time to answer (10–45 s). The player on turn types their answer on their phone, or you tap **Good answer, next turn** / **Out**. Every table game also has **+1 / −1** buttons per team.

## What's new: co-hosts

- **Make a player a co-host:** on the host page, tap **Co-host** next to a joined player. Their phone gets a **Host** tab with a remote for the game being played: Correct, Pass, End turn, Start the next team's turn, Good answer / Out, +1 / −1, Reveal, Finish game and award the night point, and night points. Tap **Co-host ✓** to take it away.
- **Co-host link:** under **Co-hosts**, **Make a co-host link** gives a one-time link (valid 30 minutes) for a device that isn't playing, like a helper's phone or a tablet. It opens `game-night-host/remote.html`.
- The remote and the host page change the same room, so the laptop, TV and phones stay in step. Game setup, the mystery lineup, clue sheets, co-hosts and ending the room stay on the main host page.
- Co-hosts can technically read the room's hidden data (such as mystery roles) with browser developer tools, although the remote never shows it.
- **Firebase rules:** republish `game-night-online.rules.json` for this release.

## What's new: buzzers, fixed actors, pinyin and fixes from the test night

- **Answer timers work:** in word battles and face-offs, running out of time puts the team or player out automatically. Charades and Lost in Translation turns also end by themselves when their clock runs out, every turn.
- **Whoever calls out first (Charades, Lost in Translation):** each team has one actor or clue-giver for the whole game, chosen from team nominations (phones can nominate when the game is next), at random, or by you. They take turns giving a set number of prompts each (3 by default) for a set number of rounds.
- **抢答 buzzer:** in those games every other phone gets a big 抢答 button. Firebase timestamps each tap, so the first to arrive wins. The TV shows who buzzed; tap **Right** (+1 to their team) or **Wrong** (they sit out that prompt and the buzzers reopen). Shouting and tapping **Red got it** still works.
- **Pinyin:** Chinese prompts on phones show pinyin underneath. Players can turn it off in Profile → Appearance.
- **Codenames:** the spymaster can type the clue or just say it. Guessers on the team whose turn it is can tap straight away, and the host page and co-host remote can tap words for players without phones.
- **Mystery evidence:** each finished secret task now removes one of that game's clues (before, it removed a future clue and that game's clue still came through).
