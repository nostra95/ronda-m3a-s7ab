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

Khassek "OAuth client ID" mn Google Cloud (naw3: Web application), w f "Authorized JavaScript origins" l'adresse dyal l'site. 7etto f `GOOGLE_CLIENT_ID`.

- Bla `GOOGLE_CLIENT_ID`: l'la3eb kaykhtar ghir smiya w teswira.
- `SESSION_SECRET`: ay ktaba twila 3chwa2iya. Blaha, koll mrra l'serveur t3awed ch3el, khass l'la3bin y3awdo ydkhlo.
- Ma kayn ta base de données: smiya w teswira kaynin f téléphone dyal l'la3eb, w l'Gmail ma kaytsejjelch.

## Les fichiers

- `game.js`: l9awa3id
- `auth.js`: t2kid dyal Google
- `server.js`: les parties w l'online
- `public/index.html`: l'interface
- `public/cards.webp`: 40 carta f tswira wa7da (10 f str: 1-7, 10, 11, 12; 3sa, sif, dhab, kass)
- `public/home.svg`: rsem dyal l'qahwa
- `public/sounds/`: les audios. Zid wla 7yed ay mp3 f dossier: `derba`, `rje3` (rje3 dderba), `missa`, `makla`, `makla-kbira` (2 cartes wla ktar mn tabla). L'jeu kaykhtar wa7ed 3chwa2iyan.
- `test.js`: `node test.js`

4 cartat l kol wa7ed f kol tar7, w tabla kat bda khawya. Ronda/tringa kay t7sbo ghir ila t3elno 9bel l'carta lwla.

L9awa3id mbniyin 3la https://www.pagat.com/fishing/ronda.html
