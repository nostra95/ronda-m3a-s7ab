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
- Ma kayn ta base de données: smiya w teswira kaynin f téléphone dyal l'la3eb, w l'Gmail ma kaytsejjelch.

## Les fichiers

- `game.js`: l9awa3id
- `auth.js`: l'code dyal t2kid
- `mail.gs`: kaysift l'code b Gmail
- `server.js`: les parties w l'online
- `public/index.html`: l'interface
- `public/cards.webp`: 40 carta f tswira wa7da (10 f str: 1-7, 10, 11, 12; 3sa, sif, dhab, kass)
- `public/home.svg`: rsem dyal l'qahwa
- `public/sounds/`: les audios. Zid wla 7yed ay mp3 f dossier: `missa`, `ronda`, `tringa`, `sghira` (20), `kbira` (21), `derba` (dderba w rje3ha), `rje3` (ghir rje3 dderba). Ila kan ktar mn wa7ed, l'jeu kaykhtar 3chwa2iyan.
- `test.js`: `node test.js`

4 cartat l kol wa7ed f kol tar7, w tabla kat bda khawya. Ronda/tringa kay t7sbo ghir ila t3elno 9bel l'carta lwla.

L9awa3id mbniyin 3la https://www.pagat.com/fishing/ronda.html
