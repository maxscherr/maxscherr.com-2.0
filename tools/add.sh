#!/usr/bin/env bash
# Add a photo, film or essay to the site.
#
#   tools/add.sh photo  <image>      "Caption"
#   tools/add.sh film   <video>      "Caption"  [--start 0:30] [--length 25]
#   tools/add.sh essay  <text file>  "Title"
#
# Options (any type):
#   --name <slug>    file name to use on the site (default: from the source file name)
#
# Film options:
#   --start <time>   where the GIF preview starts in the video (default 0)
#   --length <sec>   GIF preview length in seconds (default 25)
#   --no-upload      encode only; upload .upload/<name>-m3u8/ to Backblaze yourself
#
# Afterwards: preview with  python3 -m http.server  and open http://localhost:8000,
# then commit and push. GitHub Pages publishes within a minute or two.

set -euo pipefail

ROOT="$(cd "$(dirname "$0")/.." && pwd)"
CONTENT="$ROOT/content.js"
BUCKET="maxscherr-com"

PHOTO_MAX=1600        # longest side, px (matches existing photos)
PHOTO_QUALITY=82
GIF_WIDTH=640
GIF_FPS=4

die() { echo "Error: $*" >&2; exit 1; }
need() { command -v "$1" >/dev/null 2>&1 || die "$1 is not installed. $2"; }

usage() { sed -n '2,19p' "$0" | sed 's/^# \{0,1\}//'; exit 1; }

[ $# -ge 3 ] || usage
TYPE="$1"; SRC="$2"; TEXT="$3"; shift 3
[ -f "$SRC" ] || die "can't find $SRC"

NAME=""; START="0"; LENGTH="25"; UPLOAD=1
while [ $# -gt 0 ]; do
  case "$1" in
    --name) NAME="$2"; shift 2 ;;
    --start) START="$2"; shift 2 ;;
    --length) LENGTH="$2"; shift 2 ;;
    --no-upload) UPLOAD=0; shift ;;
    *) die "unknown option $1" ;;
  esac
done

slugify() { echo "$1" | tr '[:upper:]' '[:lower:]' | sed -E 's/[^a-z0-9]+/-/g; s/^-+|-+$//g'; }
[ -n "$NAME" ] || NAME="$(slugify "$(basename "${SRC%.*}")")"
NAME="$(slugify "$NAME")"
[ -n "$NAME" ] || die "couldn't make a file name; pass --name"

# Escape text for a double-quoted JS string
js() { printf '%s' "$1" | sed -e 's/\\/\\\\/g' -e 's/"/\\"/g'; }

# Insert an entry just before the closing "];" of the CONTENT list
add_entry() {
  local entry="$1" tmp
  tmp="$(mktemp)"
  ENTRY="  $entry," awk '
    BEGIN { line = ENVIRON["ENTRY"] }
    { lines[NR] = $0 }
    $0 ~ /^\];[[:space:]]*$/ { last = NR }
    END { for (i = 1; i <= NR; i++) { if (i == last) print line; print lines[i] } }
  ' "$CONTENT" > "$tmp"
  grep -qF -- "$entry" "$tmp" || { rm -f "$tmp"; die "couldn't find the end of the list in content.js"; }
  mv "$tmp" "$CONTENT"
}

case "$TYPE" in

  photo)
    OUT="photos/$NAME.jpg"
    [ ! -e "$ROOT/$OUT" ] || die "$OUT already exists; pass --name"
    if command -v sips >/dev/null 2>&1; then   # macOS built-in
      W=$(sips -g pixelWidth "$SRC" | awk '/pixelWidth/ {print $2}')
      H=$(sips -g pixelHeight "$SRC" | awk '/pixelHeight/ {print $2}')
      if [ "$W" -gt "$PHOTO_MAX" ] || [ "$H" -gt "$PHOTO_MAX" ]; then
        sips -s format jpeg -s formatOptions "$PHOTO_QUALITY" -Z "$PHOTO_MAX" "$SRC" --out "$ROOT/$OUT" >/dev/null
      else
        sips -s format jpeg -s formatOptions "$PHOTO_QUALITY" "$SRC" --out "$ROOT/$OUT" >/dev/null
      fi
    elif command -v magick >/dev/null 2>&1 || command -v convert >/dev/null 2>&1; then
      IM="$(command -v magick || command -v convert)"
      "$IM" "$SRC" -auto-orient -resize "${PHOTO_MAX}x${PHOTO_MAX}>" -strip -quality "$PHOTO_QUALITY" "$ROOT/$OUT"
    else
      die "need sips (macOS) or ImageMagick to process photos"
    fi
    add_entry "{ type: \"photo\", src: \"$OUT\", caption: \"$(js "$TEXT")\" }"
    echo "Added $OUT"
    ;;

  film)
    need ffmpeg "Install it with:  brew install ffmpeg"
    GIF="thumbs/$NAME.gif"
    HLS_DIR="$ROOT/.upload/$NAME-m3u8"
    [ ! -e "$ROOT/$GIF" ] || die "$GIF already exists; pass --name"

    echo "Making the GIF preview..."
    ffmpeg -v error -y -ss "$START" -t "$LENGTH" -i "$SRC" \
      -vf "fps=$GIF_FPS,scale=$GIF_WIDTH:-2:flags=lanczos,split[a][b];[a]palettegen[p];[b][p]paletteuse" \
      -loop 0 "$ROOT/$GIF"

    echo "Encoding the streaming version (this takes a while)..."
    rm -rf "$HLS_DIR"; mkdir -p "$HLS_DIR"
    ffmpeg -v error -stats -y -i "$SRC" \
      -map 0:v:0 -map '0:a:0?' \
      -c:v libx264 -preset slow -crf 20 -profile:v high -pix_fmt yuv420p \
      -vf "scale='min(1920,iw)':-2" -force_key_frames "expr:gte(t,n_forced*6)" \
      -c:a aac -b:a 192k -ac 2 \
      -hls_time 6 -hls_playlist_type vod -hls_segment_filename "$HLS_DIR/seg_%03d.ts" \
      "$HLS_DIR/index.m3u8"

    if [ "$UPLOAD" = 1 ]; then
      need b2 "Install with  brew install b2-tools  and sign in with  b2 account authorize  (or rerun with --no-upload)"
      echo "Uploading to Backblaze..."
      b2 sync "$HLS_DIR" "b2://$BUCKET/$NAME-m3u8"
    else
      echo "Skipped upload. Upload the folder .upload/$NAME-m3u8 to the $BUCKET bucket as $NAME-m3u8/"
    fi

    add_entry "{ type: \"film\", thumb: \"$GIF\", video: VIDEO_HOST + \"/$NAME-m3u8/index.m3u8\", caption: \"$(js "$TEXT")\" }"
    echo "Added $GIF ($(du -h "$ROOT/$GIF" | cut -f1)) and $NAME-m3u8"
    ;;

  essay)
    OUT="essays/$NAME.txt"
    [ ! -e "$ROOT/$OUT" ] || die "$OUT already exists; pass --name"
    cp "$SRC" "$ROOT/$OUT"
    add_entry "{ type: \"essay\", title: \"$(js "$TEXT")\", file: \"$OUT\" }"
    echo "Added $OUT"
    ;;

  *) usage ;;
esac
