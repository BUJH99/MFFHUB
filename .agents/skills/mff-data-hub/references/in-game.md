# Looking things up in the real game

Use this for anything about MARVEL Future Fight that is worth seeing in the game itself. It is not limited to heroes. Typical cases:

- **Modes:** PvP, World Boss, Alliance Battle, Otherworld, Timeline, story and event content, with their rules, seasons, rewards, and rankings.
- **Items and growth:** cards, X-Swords, team-ups, CTP, artifacts, emblems, ISO-8, Uru, gear, uniforms, shops, and currencies.
- **Characters:** traits, abilities, skills, leader effects, names, and list order.
- **Look and wording:** screen layout, icons, colors, animation, and the official Korean terms, as a reference when designing or naming something in the app.
- **News:** what an update, notice, or new season changed.

Also use it when the user simply asks to look at something in the game. Skip it when the source, the generated catalog, or the tests already answer the question.

The game runs from a separate local project, `Waydroid_mff`, normally a sibling of this checkout (`../Waydroid_mff`). It exists only on the owner's PC. If the folder or the `WaydroidMFF` WSL distribution is missing, say that the in-game check was not done. Its `README.md` owns the commands. Read it before running anything, since the list below is only a pointer.

## Cheapest source first

1. **Saved scan, heroes only.** `data/heroes/<characterId>.json` holds one record per hero: stats, gear, type, ISO-8, artifact, special gear, and uniforms with `hubPortraitId` and `hubName`. Character ids match this catalog. Check `source.capturedAt`, `nameSource`, and `needsReview`: the values were read from screenshots and age with every game update. The records describe the owner's account. They do not list side, species, gender, or abilities.
2. **Saved screenshots.** `scans/<run>/<n>/` holds the images behind a record, when they are still on disk.
3. **The live game.** Needed for everything else. For any topic other than heroes, start here.

## Live check

1. See whether the game is already up with `wsl.exe --list --running --quiet`. Any `wsl.exe -d WaydroidMFF …` command boots the distribution, so do not use one to probe.
2. If it is not running, ask before starting it. `Start-MFF.cmd` opens a window and holds its console, so run it in the background. Login, terms, and updates are the user's to handle.
3. Ask the user to open the screen in question, then capture it into `output/<task>/` from Bash:

   ```bash
   wsl.exe -d WaydroidMFF -u root --exec waydroid shell -- screencap -p > output/<task>/screen.png
   ```

   This works on every screen. `Scan-MFF.cmd` works only on a hero's info screen, where `Scan-MFF.cmd check` confirms the screen and `Scan-MFF.cmd save` stores the current tab under `scans/`.
4. Compare the capture with the app, and report the game version, the date, and what was and was not seen.

## Limits

- This is a live account. Look and capture only. Do not tap, equip, buy, claim, enter battles, or send input unless the user asked for that exact action. `Scan-MFF.cmd scan` and `all` page through heroes on their own, and `all` takes about an hour: run them only on request.
- Do not run `Stop-MFF.cmd` or `Restart-MFF-Only.cmd` on a session you did not start. Unsaved battle progress is lost.
- Captures and hero records can show account details, and this repository is public. Keep them in `output/` or in `Waydroid_mff`. Never commit them or copy account values into fixtures, docs, or commit messages.
- A confirmed difference is fixed at its source: catalog facts through the sync inputs, personal data only when the user asks for it.
