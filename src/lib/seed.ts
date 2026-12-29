import { seedArtists, seedStyles } from "./catalog";
import { sql, usingMysql } from "./db";
import { newId } from "./ids";

function insertIgnore(table: string): string {
  return usingMysql() ? `insert ignore into ${table}` : `insert into ${table}`;
}

function conflictNothing(): string {
  return usingMysql() ? "" : " on conflict (id) do nothing";
}

function wav(freq: number, seconds = 3): Buffer {
  const sampleRate = 22050;
  const samples = sampleRate * seconds;
  const data = Buffer.alloc(44 + samples * 2);
  data.write("RIFF", 0);
  data.writeUInt32LE(36 + samples * 2, 4);
  data.write("WAVE", 8);
  data.write("fmt ", 12);
  data.writeUInt32LE(16, 16);
  data.writeUInt16LE(1, 20);
  data.writeUInt16LE(1, 22);
  data.writeUInt32LE(sampleRate, 24);
  data.writeUInt32LE(sampleRate * 2, 28);
  data.writeUInt16LE(2, 32);
  data.writeUInt16LE(16, 34);
  data.write("data", 36);
  data.writeUInt32LE(samples * 2, 40);
  for (let i = 0; i < samples; i++) {
    const t = i / sampleRate;
    const env = Math.min(1, t * 8) * Math.min(1, (seconds - t) * 4);
    const sample = Math.sin(2 * Math.PI * freq * t) * 0.22 * env;
    data.writeInt16LE(Math.round(sample * 32767), 44 + i * 2);
  }
  return data;
}

export async function seedCatalog(): Promise<void> {
  for (const style of seedStyles) {
    await sql(
      `${insertIgnore("styles")} (id, name) values ($1, $2)${conflictNothing()}`,
      [style.id, style.name],
    );
  }
  await sql(
    `${insertIgnore("artists")} (id, name) values ('artist_mixolidia', 'Mixolidia')${conflictNothing()}`,
  );
  for (const artist of seedArtists) {
    await sql(
      `${insertIgnore("artists")} (id, name) values ($1, $2)${conflictNothing()}`,
      [artist.id, artist.name],
    );
    await sql(
      `${insertIgnore("artist_styles")} (artist_id, style_id) values ($1, $2)${usingMysql() ? "" : " on conflict (artist_id, style_id) do nothing"}`,
      [artist.id, artist.styleId],
    );
  }
}

export async function linkWorksToCatalog(): Promise<void> {
  const works = await sql<{ id: string; artist: string; artist_id: string | null }>(
    "select id, artist, artist_id from works where artist_id is null and app = 'playlist'",
  );
  for (const work of works) {
    const name = work.artist.trim();
    if (name === "") continue;
    const existing = await sql<{ id: string }>(
      "select id from artists where lower(name) = lower($1)",
      [name],
    );
    const artistId = existing[0]?.id ?? newId("artist");
    if (!existing[0]) {
      await sql(`${insertIgnore("artists")} (id, name) values ($1, $2)${conflictNothing()}`, [artistId, name]);
    }
    await sql("update works set artist_id = $2, artist = $3 where id = $1", [work.id, artistId, name]);
  }
}

export async function seedIfEmpty(): Promise<void> {
  const rows = await sql<{ n: number }>("select count(*) as n from works");
  if ((rows[0]?.n ?? 0) > 0) return;

  const works = [
    {
      id: "work_puerto",
      title: "Puerto Norte",
      artist: "Mixolidia",
      notes: "Canción de ejemplo para probar versiones.",
      versions: [
        { id: "ver_puerto_demo", name: "Demo", freq: 220, file: "puerto-norte-demo.wav" },
        { id: "ver_puerto_ensayo", name: "Ensayo", freq: 247, file: "puerto-norte-ensayo.wav" },
      ],
    },
    {
      id: "work_luz",
      title: "Luz de ensayo",
      artist: "Mixolidia",
      notes: "",
      versions: [{ id: "ver_luz_acustica", name: "Acústica", freq: 294, file: "luz-de-ensayo-acustica.wav" }],
    },
    {
      id: "work_tren",
      title: "Último tren",
      artist: "Mixolidia",
      notes: "",
      versions: [{ id: "ver_tren_vivo", name: "En vivo", freq: 330, file: "ultimo-tren-en-vivo.wav" }],
    },
  ];

  for (const work of works) {
    await sql(
      `${insertIgnore("works")} (id, title, artist, artist_id, notes, is_sample) values ($1, $2, $3, 'artist_mixolidia', $4, true)${conflictNothing()}`,
      [work.id, work.title, work.artist, work.notes],
    );
    for (const version of work.versions) {
      const audio = wav(version.freq);
      await sql(
        `${insertIgnore("versions")}
          (id, work_id, name, file_name, mime_type, duration_seconds, byte_size, audio, is_sample)
         values ($1, $2, $3, $4, 'audio/wav', 3, $5, $6, true)${conflictNothing()}`,
        [version.id, work.id, version.name, version.file, audio.length, audio],
      );
    }
  }

  await sql(`${insertIgnore("playlists")} (id, name, is_sample) values ('pl_ensayo', 'Ensayo de jueves', true)${conflictNothing()}`);
  await sql(
    `${insertIgnore("playlist_items")} (id, playlist_id, version_id, position) values ('pli_1', 'pl_ensayo', 'ver_puerto_ensayo', 0)${conflictNothing()}`,
  );
  await sql(
    `${insertIgnore("playlist_items")} (id, playlist_id, version_id, position) values ('pli_2', 'pl_ensayo', 'ver_luz_acustica', 1)${conflictNothing()}`,
  );
  await sql(
    `${insertIgnore("setlists")} (id, name, venue, show_date, notes, is_sample)
     values ('sl_sala', 'Sala chica', 'Sala de ensayo', '2026-12-28', 'Entrar sin pausa entre el segundo y el tercero.', true)${conflictNothing()}`,
  );
  await sql(
    `${insertIgnore("setlist_items")} (id, setlist_id, version_id, position, stage_note) values ('sli_1', 'sl_sala', 'ver_puerto_ensayo', 0, 'Contar 4 y entrar con guitarra.')${conflictNothing()}`,
  );
  await sql(
    `${insertIgnore("setlist_items")} (id, setlist_id, version_id, position, stage_note) values ('sli_2', 'sl_sala', 'ver_luz_acustica', 1, 'Bajar un tono si hace falta.')${conflictNothing()}`,
  );
  await sql(
    `${insertIgnore("setlist_items")} (id, setlist_id, version_id, position, stage_note) values ('sli_3', 'sl_sala', 'ver_tren_vivo', 2, 'Cierre. Dejar el último acorde.')${conflictNothing()}`,
  );
}

export async function seedSetlistIfEmpty(): Promise<void> {
  const rows = await sql<{ n: number }>("select count(*) as n from works where app = 'setlist'");
  if ((rows[0]?.n ?? 0) > 0) return;

  const works = [
    {
      id: "work_set_cover",
      title: "La balsa",
      artist: "Los Gatos",
      songKind: "cover",
      notes: "Cover de ejemplo para armar el set.",
      version: { id: "ver_set_cover", name: "Ensayo", freq: 196, file: "la-balsa-ensayo.wav" },
    },
    {
      id: "work_set_own",
      title: "Camino propio",
      artist: "Mixolidia",
      songKind: "original",
      notes: "Tema propio de ejemplo.",
      version: { id: "ver_set_own", name: "Demo", freq: 262, file: "camino-propio-demo.wav" },
    },
  ];

  for (const work of works) {
    await sql(
      `${insertIgnore("works")} (id, title, artist, notes, is_sample, app, song_kind) values ($1, $2, $3, $4, true, 'setlist', $5)${conflictNothing()}`,
      [work.id, work.title, work.artist, work.notes, work.songKind],
    );
    const audio = wav(work.version.freq);
    await sql(
      `${insertIgnore("versions")}
        (id, work_id, name, file_name, mime_type, duration_seconds, byte_size, audio, is_sample)
       values ($1, $2, $3, $4, 'audio/wav', 3, $5, $6, true)${conflictNothing()}`,
      [work.version.id, work.id, work.version.name, work.version.file, audio.length, audio],
    );
  }

  await sql(
    `${insertIgnore("playlists")} (id, name, is_sample, app) values ('pl_set_covers', 'Covers del ensayo', true, 'setlist')${conflictNothing()}`,
  );
  await sql(
    `${insertIgnore("playlist_items")} (id, playlist_id, version_id, position) values ('pli_set_1', 'pl_set_covers', 'ver_set_cover', 0)${conflictNothing()}`,
  );
  await sql(
    `${insertIgnore("playlist_items")} (id, playlist_id, version_id, position) values ('pli_set_2', 'pl_set_covers', 'ver_set_own', 1)${conflictNothing()}`,
  );
  await sql(
    `${insertIgnore("setlists")} (id, name, venue, show_date, notes, is_sample, app)
     values ('sl_set_sala', 'Show de covers', 'Sala de ensayo', '2026-12-28', 'Abrir con el cover y cerrar con el tema propio.', true, 'setlist')${conflictNothing()}`,
  );
  await sql(
    `${insertIgnore("setlist_items")} (id, setlist_id, version_id, position, stage_note) values ('sli_set_1', 'sl_set_sala', 'ver_set_cover', 0, 'Entrar suave.')${conflictNothing()}`,
  );
  await sql(
    `${insertIgnore("setlist_items")} (id, setlist_id, version_id, position, stage_note) values ('sli_set_2', 'sl_set_sala', 'ver_set_own', 1, 'Cierre con el tema propio.')${conflictNothing()}`,
  );
}

export async function seedKaraokeLyrics(): Promise<void> {
  const works = await sql<{ id: string }>("select id from works where id = 'work_puerto'");
  if (!works[0]) return;
  const samples = [
    {
      id: "work_puerto",
      singer: "solista",
      lyrics: "El puerto guarda la luz\nY el ensayo empieza otra vez\nSi se me olvida el verso\nLa pantalla me lo devuelve",
    },
    {
      id: "work_luz",
      singer: "grupo",
      lyrics: "Ana: Luz de ensayo, quédate\nLuis: Que el cover no se apague\nAna: Si falta la palabra\nLuis: La memoria sigue el compás",
    },
    {
      id: "work_tren",
      singer: "solista",
      lyrics: "Último tren, no te vayas\nTodavía queda una estrofa\nCanto sobre la pista\nY el estribillo vuelve solo",
    },
  ];
  const conflict = usingMysql() ? "" : " on conflict (work_id) do nothing";
  for (const sample of samples) {
    await sql(
      `${insertIgnore("karaoke_lyrics")} (work_id, lyrics, singer_mode) values ($1, $2, $3)${conflict}`,
      [sample.id, sample.lyrics, sample.singer],
    );
  }
}

export async function seedSetlistTracksIfEmpty(): Promise<void> {
  const works = await sql<{ id: string }>("select id from works where id = 'work_set_cover'");
  if (!works[0]) return;
  const rows = await sql<{ n: number }>("select count(*) as n from work_tracks where work_id = 'work_set_cover'");
  if ((rows[0]?.n ?? 0) > 0) return;
  const tracks = [
    { id: "trk_set_bajo", name: "Bajo", freq: 98, file: "la-balsa-bajo.wav", position: 0 },
    { id: "trk_set_guitarra", name: "Guitarra", freq: 196, file: "la-balsa-guitarra.wav", position: 1 },
    { id: "trk_set_voz", name: "Voz", freq: 294, file: "la-balsa-voz.wav", position: 2 },
  ];
  for (const track of tracks) {
    const audio = wav(track.freq, 4);
    await sql(
      `${insertIgnore("work_tracks")}
        (id, work_id, name, file_name, mime_type, byte_size, audio, position, volume, muted, is_sample)
       values ($1, 'work_set_cover', $2, $3, 'audio/wav', $4, $5, $6, 1, false, true)${conflictNothing()}`,
      [track.id, track.name, track.file, audio.length, audio, track.position],
    );
  }
}
