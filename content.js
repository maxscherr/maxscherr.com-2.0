// Everything shown on the site. The grid shuffles on every visit, so order here doesn't matter.
// tools/add.sh appends new entries for you; you can also edit this file by hand.
//
//   Photo: { type: "photo", src: "photos/name.jpg", caption: "..." }
//   Film:  { type: "film",  thumb: "thumbs/name.gif", video: "https://.../index.m3u8", caption: "..." }
//   Essay: { type: "essay", title: "...", file: "essays/name.txt" }

const VIDEO_HOST = "https://f005.backblazeb2.com/file/maxscherr-com";

const CONTENT = [
  { type: "photo", src: "photos/godard-1.jpg", caption: "Max Scherr replicating the iconic image of Jean-Luc Godard in the year 2025" },
  { type: "photo", src: "photos/blinmondo-3.jpg", caption: "Oleg Blinov replicating the iconic image of Jean-Paul Belmondo in the year 2025" },
  { type: "essay", title: "Return to Form", file: "essays/return-to-form.txt" },
  { type: "film", thumb: "thumbs/b4f-teaser-v3-thumb.gif", video: VIDEO_HOST + "/b4f-teaser-v3-m3u8/index.m3u8", caption: "BORIS 4 FREEDOM, a DREADful teaser from the year 2026" },
  { type: "film", thumb: "thumbs/hodge-podge-teaser-thumb.gif", video: VIDEO_HOST + "/hodge-podge-h264-m3u8/index.m3u8", caption: "Hodge-Podge, a short film from the year 2025" },
  { type: "film", thumb: "thumbs/volna-thumb.gif", video: VIDEO_HOST + "/volna-m3u8/index.m3u8", caption: "Daite Tank (!) - Volna, a music video from the year 2019" },
  { type: "photo", src: "photos/b4f-poster-1.jpg", caption: "BORIS 4 FREEDOM, a principal poster for a feature film from the year 2026" },
  { type: "photo", src: "photos/cacti.jpg", caption: "Two cacti in Joshua Tree" },
  { type: "photo", src: "photos/alcatraz.jpg", caption: "Prison is life" },
  { type: "essay", title: "Playground", file: "essays/playground.txt" },
  { type: "photo", src: "photos/berlin-2026.jpg", caption: "Berlin, obviously" },
  { type: "photo", src: "photos/modestovs-2026.jpg", caption: "What is love? Moskva." },
  { type: "photo", src: "photos/metrograph-2026-1.jpg", caption: "Stars in the making. Boris premiere." },
  { type: "photo", src: "photos/metrograph-2026-2.jpg", caption: "Are we underground yet?" },
  { type: "essay", title: "Ruminations on the End of the World", file: "essays/ruminations-on-the-end-of-the-world.txt" },
];
