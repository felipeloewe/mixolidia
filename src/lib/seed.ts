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
    "select id, artist, artist_id from works where artist_id is null",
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
