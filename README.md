# Fogsworn

![Ten knights in animal helms at a candlelit round table in a ruined castle on a lake](docs/gallery/round-table.jpg)

A hidden-role game for 5–10 friends in the browser, in 3D, in Vietnamese and English. Knights sit at a round
stone table in a ruined lake castle; some of them serve Mordred. The rules and role names follow the Arthurian
hidden-role classics; the game's name, artwork, characters, texts and sounds are original.

- **Backend:** Java 21 + Spring Boot (WebSocket, Jackson), built with Maven. The server owns every rule and
  sends each seat only what that player may know, so a secret never reaches the wrong browser.
- **Frontend:** React + TypeScript + Vite. The table is drawn with plain WebGL2, no 3D library.
- Talk happens outside the game (Discord, Zalo…): the host can put the call link in the lobby.

## Gallery

All pictures are taken in the game itself, drawn by its own renderer.

<table>
  <tr>
    <td width="50%"><img src="docs/gallery/vote.jpg" alt="Knights at the table, the votes above their heads"><br><sub>The vote: everybody shows their hand at once</sub></td>
    <td width="50%"><img src="docs/gallery/into-the-fog.jpg" alt="Two chairs stand empty, their knights fading into the mist"><br><sub>The team walks into the fog</sub></td>
  </tr>
  <tr>
    <td width="50%"><img src="docs/gallery/your-chair.jpg" alt="The table seen from a chair, swords and candles under the moon"><br><sub>First person: the view from your own chair</sub></td>
    <td width="50%"><img src="docs/gallery/good-wins.jpg" alt="The castle in golden light, all roles shown"><br><sub>The end: every role comes to light</sub></td>
  </tr>
</table>

## Quick start

With JDK 21 and Maven installed:

```bash
cd server
mvn package
java -jar target/fogsworn.jar
```

Without Maven, `./mvnw package` does the same once `server/.mvn/wrapper/maven-wrapper.properties` exists.
The first build downloads the Spring libraries and Node.js, so it needs a network connection. Open
http://localhost:8080, type a name, press **Create a room** and send the invite link to your friends.
The host can fill empty chairs with computer players. Change the port with `PORT=9000`.

## Deploying on Render

The repo ships a `render.yaml` (free plan, Singapore). Push the repo to GitHub, then in Render: Dashboard →
**New** → **Blueprint** → pick the repo → **Apply**. A push to `main` goes live only when both jobs of
`.github/workflows/ci.yml` are green. The free plan sleeps after about 15 minutes without visitors, takes about
a minute to wake, and does not keep rooms across a sleep or a deploy.

Any other Docker host works too: `docker build -t fogsworn . && docker run -p 8080:8080 fogsworn`.

## Development

```bash
cd server && mvn spring-boot:run           # server on :8080
cd client && npm install && npm run dev    # http://localhost:5173, proxies /ws to :8080
```

- `mvn test` in `server/`: rules, whole games with computer players at every table size, and a test that no view
  sent to a player gives away what that player may not know.
- `node scripts/smoke-multiplayer.mjs http://localhost:8080 7`: plays a full game over real sockets.
- `npm run typecheck` in `client/`, and `npm run check:films`: before the roles are public, no cutscene, light or
  background sound depends on a player's role, and none tells its ending early.

Rooms are saved as `data/rooms/CODE.jsonl` and replayed after a restart. `DATA_DIR=/path` moves the folder,
`DATA_DIR=none` turns saving off.

## The 3D table

`client/src/scene/` holds the scene: `scene.ts` (knights, camera, drawing), `shaders.ts`, `gl.ts` (helpers) and
`Stage.tsx`, which turns the game state into what the table shows.

- **Two views:** third person sees the whole table, first person sits in your chair (drag to look around). The
  eye button switches; the choice is remembered on the device.
- **Speed:** the light on the castle is worked out in advance and stored in two textures (moon and candles), so
  a frame only has to shade the knights. On slow devices the scene lowers its resolution, then drops the moving
  shadows. `localStorage['fs.q'] = 'low'` or `'high'` fixes the level.
- **Light:** every phase has its own (`MOODS` in `scene.ts`, chosen in `look.ts`): dusk in the lobby with a candle more for
  everybody who sits down, low candles for a vote, a dark table while a team is away, brighter or guttering candles after a
  quest. The sky goes from dusk to midnight and grows pale again on the fifth quest.
- **No WebGL2?** There is no second table to maintain. The seats become a plain list of names with the same marks and buttons, a card says why, and **Try again** reloads the page into the same seat. The same list stands in while the scene loads, and a scene that is lost in the middle of a game comes back by itself; after three losses in a minute it gives up.

### Cutscenes

Seven moments play as short films over the same table, one file each in `client/src/scene/film/`: the way in, the votes, the
team leaving, a quest's result, the blood moon, the assassin's strike and the end. `types.ts` says what a film may take over
(camera, poses, candles, light), and `motion.ts` has the timing and camera tools.

- `playback.ts` compares each new state with the one before. While a film plays, the page stays on the old state, so no
  button, score or sound tells the ending first. If the table moves on, the film is cut and the page catches up.
- A film only gets what this player's page was sent. Up to the black screen, a strike that finds Merlin and one that
  misses are the same film; up to the show of hands, so are all votes.
- The night of the roles is not a film: the table goes dark for as long as the role card is held, and only the eyes that
  role may know stay lit (`nightOf` in `look.ts`). It sounds the same for every role, because friends are listening.
- Some of it belongs to the table and stays with films off: the leader's candle goes round, a candle goes out for every
  team turned down, and mist covers the table after the fourth.
- A tap skips a film on that page only. **Settings** has three speeds: normal, fast, off. Off is the default when
  the device asks for less motion. A page that just connected, sits in the background or draws under 9 pictures a second
  shows the table as it is, without a film.
- The server adds the length of a film to the clock of the phase it opens (`OPEN_MS`, `GATE_MS` and `MOON_MS` in
  `Room.java`), and computer players wait for it. A new film in front of a decision needs the same.
- A film may not run slower than the table: what the dark bars hide is not drawn, and a device that still lags draws films
  with fewer pixels.
- `npm run dev`, then http://localhost:5173/film.html: every film at every table size, with a slider to any second.
  **Measure** times each one against the table on the machine it runs on. The page is not part of the build.

### Sound

All sounds are made in the browser, no files. `shared/sound.ts` has the short ones and the volume (30 of 100 for a new
player), `shared/air.ts` says how much wind, water and candle crackle each phase has, and `shared/ambience.ts` plays them.
The volume and the background are in **Settings**, per device.

The files in `client/public/scene/` are generated, not drawn by hand. To change the castle or the knights, edit
the scripts in `tools/scene/` and run `tools/scene/build.sh` (needs Node 22, gcc, Python with numpy and Pillow;
about six minutes).

| Script | Does |
| --- | --- |
| `sculpt.mjs` | models the knights, helms, chair, swords and lantern |
| `lod.c` | cuts each model to a few thousand triangles and bakes soft shade into it |
| `world.mjs` | builds the ruins and the table and lays them out on one texture |
| `bake.c`, `sky.c` | ray-trace moonlight and candlelight; paint the sky |
| `pack.py` | writes `client/public/scene/` |
