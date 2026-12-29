import pg from "pg";

const url = process.env.DATABASE_URL?.trim() ?? "";
if (url === "") {
  console.log("seed: local library is filled when the app starts");
  process.exit(0);
}

function wav(freq, seconds = 3) {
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

const client = new pg.Client({ connectionString: url });
await client.connect();
try {
  const existing = await client.query("select count(*)::int as n from works");
  if ((existing.rows[0]?.n ?? 0) > 0) {
    console.log("seed: library already has songs");
    process.exit(0);
  }

  const works = [
    ["work_puerto", "Puerto Norte", "Mixolidia", "Canción de ejemplo para probar versiones."],
    ["work_luz", "Luz de ensayo", "Mixolidia", ""],
    ["work_tren", "Último tren", "Mixolidia", ""],
  ];
  for (const work of works) {
    await client.query(
      "insert into works (id, title, artist, notes, is_sample) values ($1, $2, $3, $4, true)",
      work,
    );
  }
  const versions = [
    ["ver_puerto_demo", "work_puerto", "Demo", "puerto-norte-demo.wav", 220],
    ["ver_puerto_ensayo", "work_puerto", "Ensayo", "puerto-norte-ensayo.wav", 247],
    ["ver_luz_acustica", "work_luz", "Acústica", "luz-de-ensayo-acustica.wav", 294],
    ["ver_tren_vivo", "work_tren", "En vivo", "ultimo-tren-en-vivo.wav", 330],
  ];
  for (const [id, workId, name, file, freq] of versions) {
    const audio = wav(freq);
    await client.query(
      `insert into versions
        (id, work_id, name, file_name, mime_type, duration_seconds, byte_size, audio, is_sample)
       values ($1, $2, $3, $4, 'audio/wav', 3, $5, $6, true)`,
      [id, workId, name, file, audio.length, audio],
    );
  }
  await client.query("insert into playlists (id, name) values ('pl_ensayo', 'Ensayo de jueves')");
  await client.query(
    "insert into playlist_items (id, playlist_id, version_id, position) values ('pli_1', 'pl_ensayo', 'ver_puerto_ensayo', 0), ('pli_2', 'pl_ensayo', 'ver_luz_acustica', 1)",
  );
  await client.query(
    "insert into setlists (id, name, venue, show_date, notes) values ('sl_sala', 'Sala chica', 'Sala de ensayo', '2026-12-28', 'Entrar sin pausa entre el segundo y el tercero.')",
  );
  await client.query(
    `insert into setlist_items (id, setlist_id, version_id, position, stage_note) values
      ('sli_1', 'sl_sala', 'ver_puerto_ensayo', 0, 'Contar 4 y entrar con guitarra.'),
      ('sli_2', 'sl_sala', 'ver_luz_acustica', 1, 'Bajar un tono si hace falta.'),
      ('sli_3', 'sl_sala', 'ver_tren_vivo', 2, 'Cierre. Dejar el último acorde.')`,
  );
  console.log("seed: sample library ready");
} finally {
  await client.end();
}
