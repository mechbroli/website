# Game Night online update

## Install on the existing site

1. In Firebase, open **Realtime Database → Rules**. Publish the included `game-night-online.rules.json` before uploading the website files. It keeps the previous room and legacy game rules. If your project has other custom rules, keep those when merging the changes. Leave Anonymous sign-in enabled.
2. Unzip this update into the directory that GitHub Pages publishes. Upload the contents at that level, with the main `index.html` beside the `game-night-host`, `online` and `games` folders.
3. Open the published site, choose **Play online → Host**, and use the room’s invite link on players’ phones. Use **Open TV scoreboard** when projecting. Keep the host tab open while rounds are being played.

The online update uses the Firebase project already configured in the old package. The main offline game menu and prompt banks carry over.

## Run a game

- Players join the existing room and are assigned to teams in rotation. The host can drag player bubbles or use their team pickers. Players can request a move and customize their emoji, photo and bubble colour from their phones.
- Pick a game on the host screen and start it. Settings appear for the game you selected. Teams used by a running game are captured when it starts. Lobby team changes apply to the next game.
- **Imposter** deals a word or optional clue word privately. Players send clues and then vote for one suspect. The host opens and closes voting.
- **Crops** has three pot rounds and three rounds with a centre pot, stealing or defending. Each team’s first assigned player is its captain and submits one sealed choice per round. The host reveals the choices together. A sole winner gains one scoreboard point.
- **Codenames** uses two teams with one clue-giver and at least one guesser per team. Clue-givers see the key on their phones. Guessers tap words on their turns. The shared board shows each word’s role as it is revealed. The winning team gains one scoreboard point.
- **Charades** offers Classic and Relay using the same decks as the local site. A turn lasts 60 seconds with two passes. The actor or host marks correct answers. **Chinese Whispers** offers Actions, Recital and Sound Effects. The phone guides the handoff order and the host scores the last player’s answer. Close the completed turn to post its points.

## Run the optional mystery across games

Start the mystery before playing the first game. Set the story, number of imposters, detective, evidence setup and final vote mode. Before each game, enter its evidence. The host marks which secret tasks succeeded when closing the game. Each success removes a removable clue. The detective privately gets the type of each successful task. The shared screen shows the success count and surviving evidence.

At the end, each eligible player chooses three different suspects. Ranked voting uses 3, 2 and 1 points. Equal voting gives each pick one point. The interface shows the combined tally only after the host closes voting.
