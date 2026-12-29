# Feature films

A film walks through one feature in a minute or two, with captions. It is
scripted like the other demos, so it can be made again when the UI changes.

It is made in two steps, so a caption's look or a zoom's speed can change
without recording again:

1. **Record.** `standard-translations.film.ts` drives the app and says what each
   moment is about: `film.caption()`, `film.zoom()`, `film.spotlight()`,
   `film.card()`. `recorder.ts` saves every painted frame at 2880×1800 and a log
   of all of that.
2. **Render.** `player.html` draws any moment of the film from the log, and
   `render.ts` turns that into an MP4 and a poster image.

## Make it

It needs `ffmpeg`, and `CHATGPT_API` in `.env` because the draft in the film is a
real one.

```bash
docker exec translation-helper-db psql -U postgres -c "CREATE DATABASE translation_helper_film"   # once

export DATABASE_URL=postgresql://postgres:postgres@localhost:5511/translation_helper_film
pnpm prisma migrate deploy && pnpm db:seed
pnpm demos:film:seed        # before every recording: the scene edits its documents

pnpm demos:film                                     # starts its own server on port 3500
pnpm demos:film:render public/release-notes/v1.7.0/standard-translations.mp4
```

While writing a scene:

- `FILM_REHEARSAL=1 pnpm demos:film` runs through it with hardly any pauses.
- `pnpm demos:film:render --at 12.5,40 <folder>` draws single moments, in seconds.
- `FILM_FPS=60` renders smoother motion; the default is 30.

If a scene stops, `demos/output/film/failed.png` shows what was on screen.
