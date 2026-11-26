# maxscherr.com

Plain HTML/CSS/JS, no build step. Hosted on GitHub Pages: pushing to `main` publishes the site.

| File | What it is |
|---|---|
| `content.js` | Every photo, film and essay on the site |
| `index.html` | Page shell (buttons, meta tags) |
| `style.css` | All styling |
| `script.js` | Grid, "Lose Form" physics mode, opening items, easter egg |
| `photos/` | Web-sized photos (longest side 1600px) |
| `thumbs/` | Film GIF previews, plus `site-thumb.jpg` (link preview image) |
| `essays/` | Essays as plain text |
| `tools/add.sh` | Adds new work |

Films are streamed from the Backblaze B2 bucket `maxscherr-com` (one `<name>-m3u8/` folder per film); only their GIF previews live in this repo.

## Adding work

One-time setup on a Mac:

```sh
brew install ffmpeg b2-tools
b2 account authorize        # paste your Backblaze application key ID and key
```

Then, from this folder:

```sh
tools/add.sh photo ~/Desktop/new-photo.jpg "Caption under the photo"
tools/add.sh film  ~/Desktop/film.mov     "Title, a short film from the year 2026" --start 1:05 --length 25
tools/add.sh essay ~/Desktop/essay.txt    "Essay Title"
```

- **photo**: resizes to 1600px, saves as JPEG in `photos/`.
- **film**: makes a GIF preview from `--start` for `--length` seconds, encodes a streaming copy, uploads it to Backblaze. Add `--no-upload` to skip the upload and drag `.upload/<name>-m3u8/` into the bucket yourself.
- **essay**: copies the text into `essays/`.
- `--name some-name` sets the file name if you don't want it taken from the source file.

Each command adds an entry to `content.js`. To change a caption or remove something, edit `content.js` directly.

Preview, then publish:

```sh
python3 -m http.server      # open http://localhost:8000
git add -A && git commit -m "Add new work" && git push
```

Keep source files (full-resolution photos, master video files) outside this folder. Everything in the repo is public on the site.
