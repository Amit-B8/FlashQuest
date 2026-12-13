# Testing the game improvements

These changes are on `feature/game-improvements`. Nothing needs Supabase.
The public site is unchanged until this branch is merged and deployed.

## Start locally

```sh
npm install
npm run dev
```

Open http://localhost:3000 (or the port printed in the terminal).
Use a separate browser profile or private window for throwaway testing.
Localhost and the public site have separate saves.

## Quick check before pushing

1. Create a set with at least five cards, then finish a Flashcards round.
   Mark one card missed. Check the score and try **Practice missed cards**.
2. Finish a Type Test with a wrong answer followed by the right answer.
   It should count as one studied card, not first-try correct.
3. On Home, claim the completed-round quest. Coins should rise by 10 once.
   Reload: the quest should still say Claimed.
4. Open **Stats, achievements & backups**. Check answers, XP, badges, and bests.
   Study stats begin with this update; old cards and coins are retained.
5. Buy a pet if needed. Feed costs 10 coins and adds 30 minutes. Reviving
   an expired pet costs half its purchase price, once.
   Customize its name. Accessories unlock at 200, 500, and 1,000 XP.
   Companions evolve visually at 25 and 100 correct answers.
6. Choose **Challenge the Book Dragon**. A set needs at least five cards.
   Win with enough correct answers: receive 25 coins and 50 bonus XP
   plus normal answer/round XP. Lose three hearts to test defeat.
7. Download a backup from the stats page. Import it into another browser
   profile/device. Review the preview, try Cancel, then import.
   Import replaces the destination save and downloads its previous save first.
   Check sets, coins, pets, and stats, then reload.
8. In browser device emulation, check Home, Stats, and Boss Battle at phone width.

Backups transfer saves manually; devices do not automatically sync.
Pet countdowns retain their real timestamps when transferred.
Use one active game tab for testing; localStorage is not a multi-device database.
Keep a backup before clearing browser data.

## Automated checks

```sh
npm test
npx tsc --noEmit
npm run build
```

The optional browser smoke check requires Google Chrome and `@playwright/test`.
If it isn't installed:

```sh
npm install --no-save --package-lock=false @playwright/test@1.55.1
```

After building, start the test server in one terminal:

```sh
node node_modules/next/dist/bin/next start -p 3100
```

Then run in another terminal:

```sh
node tests/game-browser.mjs
```

It uses isolated browser profiles with test data, exercises rewards and a backup
transfer, and writes a phone screenshot to ignored `test-results/`.
It does not change your regular browser save.

## GitHub when you are happy with local testing

```sh
git status
git push -u origin feature/game-improvements
```

Open a pull request from this branch into `main` on GitHub.
Review and merge only when you are ready to update the public app.

