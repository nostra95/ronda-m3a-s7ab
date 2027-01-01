# Ronda m3a s7ab

Ronda online f navigateur: 2 la3bin wla 4 (jouj l jouj), m3a bot ila khass chi wa7ed.

## Khddemha 3la l'PC

```bash
node server.js
```

Khass Node 18 wla ktar. Ma kayn ta `npm install`. 7ell http://localhost:3000.
S7abk li f nefs l'wifi ydkhlo b l'adresse li katban f terminal.

## 7ettha online

Ay hébergeur kay9bel Node ghadi ykhddem (Render, Railway, Fly.io, VPS):

- Build command: `node test.js`
- Start command: `node server.js`
- `PORT` kay3tih l'hébergeur bo7do
- Khlli **instance wa7da**: les parties kaynin f mémoire, w kayt7ydo ila l'serveur t3awed ch3el.

## L'compte b Gmail

L'la3eb kaykteb smito w Gmail dyalo, kaywslo code dyal 6 ar9am, w kayktbo f l'jeu. Les emails kaysifthom `mail.gs` (Google Apps Script) mn Gmail dyal moul l'jeu, ta9riban 100 f nhar.

- `MAIL_URL`: l'adresse dyal `mail.gs` mn b3d ma deployitih. Khelliha serriya. Blaha, l'la3eb kaykhtar ghir smiya w teswira.
- L'Gmail ma kaytsejjelch, w smiya w teswira kaynin f téléphone dyal l'la3eb.
- `mail.gs` kaykhebbi l'matchs, l'points w akhir 10 (b ramz, machi b l'Gmail). Ila tbeddel: Déployer > Gérer les déploiements > crayon > Nouvelle version. **L'adresse khassha tb9a hiya hiya**, 7it l'comptes mrboutin biha.
- Li qelleb b smiya kaychouf ghir smiya, avatar w niveau. L'da3wa katwsel ghir l li fate7 l'site.
- Styles dyal tabla: `STYLES` w `.t1`, `.t2`, `.t3` (teswira: `moul.webp`) f `public/index.html`.
- Akhir war9a (dima dyal li ferre9): ila kla b 12 +5 lih, ila kla b 1 +5 l'khasm. Ila ma kla walo w l'khasm howa akhir wa7ed kla, +5 l'khasm.
- Trou7 (40 war9a): kayrbe7 li jab n9at ktar fihom, w ila t3adlo li 3ndo wra9 ktar (`closeHand` f `game.js`).
- Ssout dyal l'le3ba kaynqess l 30% mlli chi wa7ed kaydwi (`hear`, `duck` f `public/index.html`).
- 2 dde 2: moul tabla y9der ybeddel l'blayss 9bel ma ybda (`swap`). L'fer9a 1 = blassa 0 w 2, l'fer9a 2 = 1 w 3.
- Points: rbe7 dde nnas 20 (10 f tar7 21), dde l'bot 5, lkhsara 0. Li khrej mn nness l'match kay7esbo lih khsara. Les niveaux: 0, 100, 300, 700, 1500, 3000, 6000 (`LEVELS` f `public/index.html`).

## Les fichiers

- `game.js`: l9awa3id
- `auth.js`: l'code dyal t2kid
- `mail.gs`: kaysift l'code b Gmail w kaykhebbi les résultats
- `stats.js`: les résultats w l'points
- `social.js`: shab, talabat w l'9elleb b smiya (l'Gmail ma kaybanch l 7ed)
- `server.js`: les parties w l'online
- `public/index.html`: l'interface
- `public/cards.webp`: 40 carta f tswira wa7da (10 f str: 1-7, 10, 11, 12; 3sa, sif, dhab, kass)
- `public/home.svg`: rsem dyal l'qahwa
- `public/sounds/`: les audios. Zid wla 7yed ay mp3 f dossier: `missa`, `ronda`, `tringa`, `sghira` (20), `kbira` (21), `derba` (dderba w rje3ha), `rje3` (ghir rje3 dderba). Ila kan ktar mn wa7ed, l'jeu kaykhtar 3chwa2iyan.
- `test.js`: `node test.js`

4 cartat l kol wa7ed f kol tar7, w tabla kat bda khawya. Ronda/tringa kay t7sbo ghir ila t3elno 9bel l'carta lwla.

L9awa3id mbniyin 3la https://www.pagat.com/fishing/ronda.html
