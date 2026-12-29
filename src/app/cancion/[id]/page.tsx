"use client";

import Link from "next/link";
import { FormEvent, useEffect, useRef, useState } from "react";
import { useParams } from "next/navigation";
import { usePlayer } from "@/components/player";
import { SongStudio } from "@/components/song-studio";
import { siteKind } from "@/lib/hosts";

type Version = {
  id: string;
  name: string;
  file_name: string;
  is_sample: boolean;
  byte_size: number;
};

type Work = {
  id: string;
  title: string;
  artist: string;
  artist_id: string | null;
  style_id: string | null;
  style_name: string | null;
  song_kind: string;
  notes: string;
  spotify_url: string;
  youtube_url: string;
  is_sample: boolean;
  versions: Version[];
};

type Style = { id: string; name: string };
type Artist = { id: string; name: string };
type SongTrack = {
  id: string;
  name: string;
  file_name: string;
  byte_size: number;
  volume: number;
  bass: number;
  bassHigh: number;
  mid: number;
  midHigh: number;
  treble: number;
  trebleHigh: number;
  muted: boolean;
  is_sample: boolean;
};

const eqBands: { key: "bass" | "bassHigh" | "mid" | "midHigh" | "treble" | "trebleHigh"; label: string }[] = [
  { key: "bass", label: "Graves 80 Hz" },
  { key: "bassHigh", label: "Graves 220 Hz" },
  { key: "mid", label: "Medios 700 Hz" },
  { key: "midHigh", label: "Medios 1.8 kHz" },
  { key: "treble", label: "Agudos 4 kHz" },
  { key: "trebleHigh", label: "Agudos 9 kHz" },
];

export default function WorkPage() {
  const params = useParams<{ id: string }>();
  const player = usePlayer();
  const [work, setWork] = useState<Work | null>(null);
  const [name, setName] = useState("");
  const [file, setFile] = useState<File | null>(null);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [fileKey, setFileKey] = useState(0);
  const [styles, setStyles] = useState<Style[]>([]);
  const [artists, setArtists] = useState<Artist[]>([]);
  const [styleId, setStyleId] = useState("");
  const [artistId, setArtistId] = useState("");
  const [catalogError, setCatalogError] = useState("");
  const [spotifyUrl, setSpotifyUrl] = useState("");
  const [youtubeUrl, setYoutubeUrl] = useState("");
  const [linkError, setLinkError] = useState("");
  const [setlistApp, setSetlistApp] = useState(false);
  const [karaokeApp, setKaraokeApp] = useState(false);
  const [karaokeLyrics, setKaraokeLyrics] = useState("");
  const [singerMode, setSingerMode] = useState("solista");
  const [karaokeSaved, setKaraokeSaved] = useState("");
  const [songKind, setSongKind] = useState("cover");
  const [artistName, setArtistName] = useState("");
  const [tracks, setTracks] = useState<SongTrack[]>([]);
  const [trackName, setTrackName] = useState("");
  const [trackFile, setTrackFile] = useState<File | null>(null);
  const [trackError, setTrackError] = useState("");
  const [trackBusy, setTrackBusy] = useState(false);
  const [trackKey, setTrackKey] = useState(0);
  const [stemFile, setStemFile] = useState<File | null>(null);
  const [stemError, setStemError] = useState("");
  const [stemBusy, setStemBusy] = useState(false);
  const [stemStatus, setStemStatus] = useState("");
  const [stemKey, setStemKey] = useState(0);
  const [stemReady, setStemReady] = useState(true);
  const [accompanyReady, setAccompanyReady] = useState(true);
  const [accompanyInstrument, setAccompanyInstrument] = useState("drums");
  const [accompanyTempo, setAccompanyTempo] = useState("120");
  const [accompanyBusy, setAccompanyBusy] = useState(false);
  const [accompanyStatus, setAccompanyStatus] = useState("");
  const [accompanyError, setAccompanyError] = useState("");
  const [recordName, setRecordName] = useState("");
  const [recording, setRecording] = useState(false);
  const [recordSeconds, setRecordSeconds] = useState(0);
  const [recordBlob, setRecordBlob] = useState<Blob | null>(null);
  const [recordUrl, setRecordUrl] = useState("");
  const [recordError, setRecordError] = useState("");
  const [recordBusy, setRecordBusy] = useState(false);
  const recorderRef = useRef<MediaRecorder | null>(null);
  const recordStreamRef = useRef<MediaStream | null>(null);
  const recordChunksRef = useRef<Blob[]>([]);
  const recordTimerRef = useRef<number>(0);

  async function load() {
    const response = await fetch(`/api/works/${params.id}`);
    if (!response.ok) {
      setWork(null);
      return;
    }
    const data = (await response.json()) as { work: Work };
    setWork(data.work);
    setStyleId(data.work.style_id ?? "");
    setArtistId(data.work.artist_id ?? "");
    setSpotifyUrl(data.work.spotify_url ?? "");
    setYoutubeUrl(data.work.youtube_url ?? "");
    setSongKind(data.work.song_kind === "original" ? "original" : "cover");
    setArtistName(data.work.artist ?? "");
    if (siteKind(window.location.host) !== "setlist") await loadArtists(data.work.style_id ?? "");
    else await loadTracks();
  }

  async function loadTracks() {
    const response = await fetch(`/api/works/${params.id}/tracks`);
    if (!response.ok) {
      setTracks([]);
      return;
    }
    const data = (await response.json()) as { tracks: SongTrack[] };
    setTracks(data.tracks);
    const stems = await fetch(`/api/works/${params.id}/stems`);
    if (!stems.ok) return;
    const stemData = (await stems.json()) as { configured?: boolean; job?: { status: string; error: string } | null };
    setStemReady(stemData.configured !== false);
    if (stemData.job?.status === "queued" || stemData.job?.status === "started" || stemData.job?.status === "importing") {
      setStemBusy(true);
      setStemStatus("Separando pistas…");
      void watchStems();
    } else if (stemData.job?.status === "failed") {
      setStemError(stemData.job.error || "No se pudieron separar las pistas.");
    } else if (stemData.job?.status === "succeeded") {
      const again = await fetch(`/api/works/${params.id}/tracks`);
      if (again.ok) {
        const next = (await again.json()) as { tracks: SongTrack[] };
        setTracks(next.tracks);
      }
    }
    const accompany = await fetch(`/api/works/${params.id}/accompany`);
    if (!accompany.ok) return;
    const accompanyData = (await accompany.json()) as { configured?: boolean; job?: { status: string; error: string } | null };
    setAccompanyReady(accompanyData.configured !== false);
    if (accompanyData.job?.status === "queued" || accompanyData.job?.status === "started" || accompanyData.job?.status === "importing") {
      setAccompanyBusy(true);
      setAccompanyStatus("Sumando el instrumento…");
      void watchAccompany();
    } else if (accompanyData.job?.status === "failed") {
      setAccompanyError(accompanyData.job.error || "No se pudo sumar el instrumento.");
    }
  }

  async function trackWav(trackId: string): Promise<Blob> {
    const response = await fetch(`/api/tracks/${trackId}/audio`);
    if (!response.ok) throw new Error("No se pudo leer la pista.");
    const raw = await response.arrayBuffer();
    const context = new AudioContext();
    const decoded = await context.decodeAudioData(raw.slice(0));
    const samples = decoded.getChannelData(0);
    const bytes = new ArrayBuffer(44 + samples.length * 2);
    const view = new DataView(bytes);
    const write = (offset: number, text: string) => {
      for (let i = 0; i < text.length; i += 1) view.setUint8(offset + i, text.charCodeAt(i));
    };
    write(0, "RIFF");
    view.setUint32(4, 36 + samples.length * 2, true);
    write(8, "WAVE");
    write(12, "fmt ");
    view.setUint32(16, 16, true);
    view.setUint16(20, 1, true);
    view.setUint16(22, 1, true);
    view.setUint32(24, decoded.sampleRate, true);
    view.setUint32(28, decoded.sampleRate * 2, true);
    view.setUint16(32, 2, true);
    view.setUint16(34, 16, true);
    write(36, "data");
    view.setUint32(40, samples.length * 2, true);
    for (let i = 0; i < samples.length; i += 1) {
      const sample = Math.max(-1, Math.min(1, samples[i] ?? 0));
      view.setInt16(44 + i * 2, sample < 0 ? sample * 0x8000 : sample * 0x7fff, true);
    }
    await context.close();
    return new Blob([bytes], { type: "audio/wav" });
  }

  async function watchAccompany() {
    for (let attempt = 0; attempt < 120; attempt += 1) {
      await new Promise((resolve) => setTimeout(resolve, 2500));
      const response = await fetch(`/api/works/${params.id}/accompany`);
      const data = (await response.json()) as { error?: string; job?: { status: string; error: string; trackName?: string } | null };
      if (!response.ok) {
        setAccompanyBusy(false);
        setAccompanyStatus("");
        setAccompanyError(data.error ?? "No se pudo seguir el instrumento.");
        return;
      }
      if (data.job?.status === "succeeded") {
        setAccompanyBusy(false);
        setAccompanyStatus(`${data.job.trackName || "El instrumento"} ya está en el multitrack.`);
        await loadTracks();
        return;
      }
      if (data.job?.status === "failed") {
        setAccompanyBusy(false);
        setAccompanyStatus("");
        setAccompanyError(data.job.error || "No se pudo sumar el instrumento.");
        return;
      }
      setAccompanyStatus(data.job?.status === "importing" ? "Guardando el instrumento…" : "Sumando el instrumento…");
    }
    setAccompanyBusy(false);
    setAccompanyStatus("");
    setAccompanyError("El instrumento está tardando más de lo esperado. Vuelve a abrir la canción en un rato.");
  }

  async function accompany(event: FormEvent) {
    event.preventDefault();
    setAccompanyBusy(true);
    setAccompanyError("");
    setAccompanyStatus("Preparando las pistas…");
    try {
      const body = new FormData();
      body.set("instrument", accompanyInstrument);
      body.set("tempo", accompanyTempo);
      if (accompanyReady) {
        for (const track of tracks) {
          body.set(`wav_${track.id}`, await trackWav(track.id), `${track.name}.wav`);
        }
      }
      const response = await fetch(`/api/works/${params.id}/accompany`, { method: "POST", body });
      const data = (await response.json()) as { error?: string };
      if (!response.ok) {
        setAccompanyBusy(false);
        setAccompanyStatus("");
        setAccompanyError(data.error ?? "No se pudo empezar el instrumento.");
        return;
      }
      setAccompanyStatus("Sumando el instrumento…");
      await watchAccompany();
    } catch {
      setAccompanyBusy(false);
      setAccompanyStatus("");
      setAccompanyError("No se pudieron preparar las pistas para Aiode.");
    }
  }

  async function watchStems() {
    for (let attempt = 0; attempt < 120; attempt += 1) {
      await new Promise((resolve) => setTimeout(resolve, 2500));
      const response = await fetch(`/api/works/${params.id}/stems`);
      const data = (await response.json()) as { error?: string; job?: { status: string; error: string } | null };
      if (!response.ok) {
        setStemBusy(false);
        setStemStatus("");
        setStemError(data.error ?? "No se pudo seguir la separación.");
        return;
      }
      if (data.job?.status === "succeeded") {
        setStemBusy(false);
        setStemStatus("Las pistas separadas ya están en el multitrack.");
        setStemFile(null);
        setStemKey((value) => value + 1);
        const tracksResponse = await fetch(`/api/works/${params.id}/tracks`);
        if (tracksResponse.ok) {
          const tracksData = (await tracksResponse.json()) as { tracks: SongTrack[] };
          setTracks(tracksData.tracks);
        }
        return;
      }
      if (data.job?.status === "failed") {
        setStemBusy(false);
        setStemStatus("");
        setStemError(data.job.error || "No se pudieron separar las pistas.");
        return;
      }
      setStemStatus(data.job?.status === "importing" ? "Guardando las pistas separadas…" : "Separando pistas…");
    }
    setStemBusy(false);
    setStemStatus("");
    setStemError("La separación está tardando más de lo esperado. Vuelve a abrir la canción en un rato.");
  }

  async function loadArtists(nextStyle: string) {
    const [styleResponse, artistResponse] = await Promise.all([
      fetch("/api/styles"),
      fetch(`/api/artists?style=${encodeURIComponent(nextStyle)}`),
    ]);
    const styleData = (await styleResponse.json()) as { styles: Style[] };
    const artistData = (await artistResponse.json()) as { artists: Artist[] };
    setStyles(styleData.styles);
    setArtists(artistData.artists);
  }

  useEffect(() => {
    const karaoke = siteKind(window.location.host) === "karaoke";
    setSetlistApp(siteKind(window.location.host) === "setlist");
    setKaraokeApp(karaoke);
    void load();
    if (karaoke) {
      void fetch(`/api/works/${params.id}/karaoke`).then(async (response) => {
        if (!response.ok) return;
        const data = (await response.json()) as { lyrics?: string; singerMode?: string };
        setKaraokeLyrics(data.lyrics ?? "");
        setSingerMode(data.singerMode === "grupo" ? "grupo" : "solista");
      });
    }
    return () => stopRecordHardware();
  }, [params.id]);

  useEffect(() => {
    return () => {
      if (recordUrl) URL.revokeObjectURL(recordUrl);
    };
  }, [recordUrl]);

  async function saveCatalog(event: FormEvent) {
    event.preventDefault();
    if (!work) return;
    setCatalogError("");
    const response = await fetch(`/api/works/${work.id}`, {
      method: "PATCH",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(
        setlistApp
          ? { title: work.title, artist: artistName, songKind, notes: work.notes }
          : { title: work.title, artistId, styleId, notes: work.notes },
      ),
    });
    const data = (await response.json()) as { error?: string };
    if (!response.ok) {
      setCatalogError(data.error ?? "No se pudo guardar el artista y el estilo.");
      return;
    }
    await load();
  }

  async function saveLinks(event: FormEvent) {
    event.preventDefault();
    if (!work) return;
    setLinkError("");
    const response = await fetch(`/api/works/${work.id}`, {
      method: "PATCH",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ spotifyUrl, youtubeUrl }),
    });
    const data = (await response.json()) as { error?: string };
    if (!response.ok) {
      setLinkError(data.error ?? "No se pudieron guardar los enlaces.");
      return;
    }
    await load();
  }

  async function separateStems(event: FormEvent) {
    event.preventDefault();
    if (!stemFile) {
      setStemError("Elige un archivo MP3 o WAV.");
      return;
    }
    setStemBusy(true);
    setStemError("");
    setStemStatus("Subiendo el archivo…");
    const body = new FormData();
    body.set("file", stemFile);
    const response = await fetch(`/api/works/${params.id}/stems`, { method: "POST", body });
    const data = (await response.json()) as { error?: string };
    if (!response.ok) {
      setStemBusy(false);
      setStemStatus("");
      setStemError(data.error ?? "No se pudo empezar la separación.");
      return;
    }
    setStemStatus("Separando pistas…");
    await watchStems();
  }

  function stopRecordHardware() {
    if (recordTimerRef.current) window.clearInterval(recordTimerRef.current);
    recordTimerRef.current = 0;
    if (recorderRef.current && recorderRef.current.state !== "inactive") recorderRef.current.stop();
    recorderRef.current = null;
    recordStreamRef.current?.getTracks().forEach((track) => track.stop());
    recordStreamRef.current = null;
  }

  function recorderMime(): string {
    const types = ["audio/webm;codecs=opus", "audio/webm", "audio/mp4", "audio/ogg"];
    return types.find((type) => MediaRecorder.isTypeSupported(type)) ?? "";
  }

  async function startRecording() {
    setRecordError("");
    if (!recordName.trim()) {
      setRecordError("Ponle nombre a la pista.");
      return;
    }
    if (!navigator.mediaDevices?.getUserMedia || typeof MediaRecorder === "undefined") {
      setRecordError("Este navegador no puede grabar audio.");
      return;
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        audio: { echoCancellation: true, noiseSuppression: true },
      });
      const mime = recorderMime();
      const recorder = mime ? new MediaRecorder(stream, { mimeType: mime }) : new MediaRecorder(stream);
      recordChunksRef.current = [];
      recorder.ondataavailable = (event) => {
        if (event.data.size > 0) recordChunksRef.current.push(event.data);
      };
      recorder.onstop = () => {
        const type = recorder.mimeType || mime || "audio/webm";
        const blob = new Blob(recordChunksRef.current, { type });
        setRecordBlob(blob);
        setRecordUrl((current) => {
          if (current) URL.revokeObjectURL(current);
          return URL.createObjectURL(blob);
        });
        stream.getTracks().forEach((track) => track.stop());
        recordStreamRef.current = null;
        setRecording(false);
      };
      recordStreamRef.current = stream;
      recorderRef.current = recorder;
      setRecordBlob(null);
      setRecordSeconds(0);
      recorder.start();
      setRecording(true);
      recordTimerRef.current = window.setInterval(() => setRecordSeconds((value) => value + 1), 1000);
    } catch {
      setRecordError("No se pudo usar el micrófono. Revisa el permiso del navegador.");
    }
  }

  function stopRecording() {
    if (recordTimerRef.current) window.clearInterval(recordTimerRef.current);
    recordTimerRef.current = 0;
    if (recorderRef.current && recorderRef.current.state !== "inactive") recorderRef.current.stop();
  }

  async function saveRecording(event: FormEvent) {
    event.preventDefault();
    if (!recordBlob) {
      setRecordError("Graba la pista antes de guardarla.");
      return;
    }
    const name = recordName.trim();
    if (!name) {
      setRecordError("Ponle nombre a la pista.");
      return;
    }
    setRecordBusy(true);
    setRecordError("");
    const ext = recordBlob.type.includes("mp4") ? "m4a" : recordBlob.type.includes("ogg") ? "ogg" : "webm";
    const body = new FormData();
    body.set("name", name);
    body.set("file", new File([recordBlob], `${name}.${ext}`, { type: recordBlob.type || "audio/webm" }));
    const response = await fetch(`/api/works/${params.id}/tracks`, { method: "POST", body });
    const data = (await response.json()) as { error?: string };
    setRecordBusy(false);
    if (!response.ok) {
      setRecordError(data.error ?? "No se pudo guardar la grabación.");
      return;
    }
    setRecordName("");
    setRecordBlob(null);
    setRecordUrl((current) => {
      if (current) URL.revokeObjectURL(current);
      return "";
    });
    setRecordSeconds(0);
    await loadTracks();
  }

  async function uploadTrack(event: FormEvent) {
    event.preventDefault();
    if (!trackFile) {
      setTrackError("Elige un archivo de audio.");
      return;
    }
    setTrackBusy(true);
    setTrackError("");
    const body = new FormData();
    body.set("name", trackName);
    body.set("file", trackFile);
    const response = await fetch(`/api/works/${params.id}/tracks`, { method: "POST", body });
    const data = (await response.json()) as { error?: string };
    setTrackBusy(false);
    if (!response.ok) {
      setTrackError(data.error ?? "No se pudo subir la pista.");
      return;
    }
    setTrackName("");
    setTrackFile(null);
    setTrackKey((value) => value + 1);
    await loadTracks();
  }

  async function saveTrack(track: SongTrack, patch: Partial<Pick<SongTrack, "volume" | "bass" | "bassHigh" | "mid" | "midHigh" | "treble" | "trebleHigh" | "muted">>) {
    const next = { ...track, ...patch };
    setTracks((current) => current.map((item) => (item.id === track.id ? next : item)));
    player.setTrackMix(track.id, next);
    const response = await fetch(`/api/tracks/${track.id}`, {
      method: "PATCH",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        volume: next.volume,
        bass: next.bass,
        bassHigh: next.bassHigh,
        mid: next.mid,
        midHigh: next.midHigh,
        treble: next.treble,
        trebleHigh: next.trebleHigh,
        muted: next.muted,
      }),
    });
    if (!response.ok) await loadTracks();
  }

  async function deleteTrack(track: SongTrack) {
    setTrackError("");
    const response = await fetch(`/api/tracks/${track.id}`, { method: "DELETE" });
    const data = (await response.json()) as { error?: string };
    if (!response.ok) {
      setTrackError(data.error ?? "No se pudo eliminar la pista.");
      return;
    }
    await loadTracks();
  }

  function playTracks(list = tracks) {
    if (!work || list.length === 0) return;
    player.playMultitrack({
      title: work.title,
      artist: work.artist,
      tracks: list.map((track) => ({
        id: track.id,
        name: track.name,
        volume: track.volume,
        bass: track.bass,
        bassHigh: track.bassHigh,
        mid: track.mid,
        midHigh: track.midHigh,
        treble: track.treble,
        trebleHigh: track.trebleHigh,
        muted: track.muted,
      })),
    });
  }

  async function upload(event: FormEvent) {
    event.preventDefault();
    if (!file) {
      setError("Elige un archivo de audio.");
      return;
    }
    setBusy(true);
    setError("");
    const body = new FormData();
    body.set("name", name);
    body.set("file", file);
    const response = await fetch(`/api/works/${params.id}/versions`, { method: "POST", body });
    const data = (await response.json()) as { error?: string };
    setBusy(false);
    if (!response.ok) {
      setError(data.error ?? "No se pudo subir la versión.");
      return;
    }
    setName("");
    setFile(null);
    setFileKey((value) => value + 1);
    await load();
    requestAnimationFrame(() => {
      document.querySelector(".list article:last-child")?.scrollIntoView({ block: "center" });
    });
  }

  if (!work) return <p className="muted">Cargando canción…</p>;

  return (
    <div className="stack">
      <div>
        <Link className="muted" href="/">Biblioteca</Link>
        <h1>
          {work.title}
          {work.is_sample ? <span className="sample">Ejemplo</span> : null}
        </h1>
        <p className="muted">
          {work.artist || "Sin artista"}
          {work.song_kind === "cover" ? " · Cover" : work.song_kind === "original" ? " · Tema propio" : ""}
          {work.style_name ? ` · ${work.style_name}` : ""}
        </p>
        {work.notes ? <p>{work.notes}</p> : null}
      </div>

      {setlistApp ? <SongStudio workId={work.id} /> : null}

      {karaokeApp ? (
        <section className="card form">
          <h2>Karaoke</h2>
          <p className="muted">La misma canción de Playlist. Cantar sobre la pista usa el acompañamiento. La ayuda de memoria muestra la letra para un cover en vivo.</p>
          <div className="row">
            <Link className="btn" href={`/karaoke/${work.id}?modo=pista`}>Cantar sobre la pista</Link>
            <Link className="ghost" href={`/karaoke/${work.id}?modo=memoria`}>Ayuda de memoria</Link>
          </div>
          <label>
            Quién canta
            <select value={singerMode} onChange={(event) => setSingerMode(event.target.value)}>
              <option value="solista">Solista</option>
              <option value="grupo">Grupo</option>
            </select>
          </label>
          <label>
            Letra
            <textarea
              value={karaokeLyrics}
              onChange={(event) => setKaraokeLyrics(event.target.value)}
              rows={8}
              placeholder={singerMode === "grupo" ? "Ana: primera línea\nLuis: segunda línea" : "Una línea por frase"}
            />
          </label>
          <p className="muted">En grupo, empieza la línea con el nombre y dos puntos para marcar quién canta.</p>
          {karaokeSaved ? <p className="muted">{karaokeSaved}</p> : null}
          <button
            className="btn"
            type="button"
            onClick={() => {
              void fetch(`/api/works/${work.id}/karaoke`, {
                method: "PUT",
                headers: { "content-type": "application/json" },
                body: JSON.stringify({ lyrics: karaokeLyrics, singerMode }),
              }).then(async (response) => {
                const data = (await response.json()) as { error?: string };
                setKaraokeSaved(response.ok ? "Letra guardada." : data.error ?? "No se pudo guardar la letra.");
              });
            }}
          >
            Guardar letra
          </button>
        </section>
      ) : null}

      <form className="card form" onSubmit={saveCatalog}>
        <h2>{setlistApp ? "Tipo y artista" : "Artista y estilo"}</h2>
        {setlistApp ? (
          <>
            <label>
              Tipo
              <select value={songKind} onChange={(event) => setSongKind(event.target.value)}>
                <option value="cover">Cover</option>
                <option value="original">Tema propio</option>
              </select>
            </label>
            <label>
              {songKind === "cover" ? "Artista original" : "Artista"}
              <input value={artistName} onChange={(event) => setArtistName(event.target.value)} />
            </label>
          </>
        ) : (
          <>
        <label>
          Estilo de música
          <select
            value={styleId}
            onChange={(event) => {
              const next = event.target.value;
              setStyleId(next);
              setArtistId("");
              void loadArtists(next);
            }}
          >
            <option value="">Elige un estilo</option>
            {styles.map((style) => (
              <option key={style.id} value={style.id}>{style.name}</option>
            ))}
          </select>
        </label>
        <label>
          Artista
          <select value={artistId} onChange={(event) => setArtistId(event.target.value)} disabled={!styleId}>
            <option value="">{styleId ? "Elige un artista" : "Primero elige el estilo"}</option>
            {artists.map((artist) => (
              <option key={artist.id} value={artist.id}>{artist.name}</option>
            ))}
          </select>
        </label>
          </>
        )}
        {catalogError ? <p className="muted">{catalogError}</p> : null}
        <button className="btn" type="submit">{setlistApp ? "Guardar tipo y artista" : "Guardar artista y estilo"}</button>
      </form>

      <form className="card form" onSubmit={saveLinks}>
        <h2>Spotify y YouTube</h2>
        <p className="muted">Si la canción todavía no tiene archivo, Escuchar usa estos enlaces.</p>
        <label>
          URL de Spotify
          <input value={spotifyUrl} onChange={(event) => setSpotifyUrl(event.target.value)} placeholder="https://open.spotify.com/track/..." />
        </label>
        <label>
          URL de YouTube
          <input value={youtubeUrl} onChange={(event) => setYoutubeUrl(event.target.value)} placeholder="https://www.youtube.com/watch?v=..." />
        </label>
        {linkError ? <p className="muted">{linkError}</p> : null}
        <button className="btn" type="submit">Guardar enlaces</button>
        {work.versions.length === 0 && (work.spotify_url || work.youtube_url) ? (
          <button
            className="ghost"
            type="button"
            onClick={() =>
              player.playQueue([
                {
                  versionId: null,
                  title: work.title,
                  versionName: work.spotify_url ? "Spotify" : "YouTube",
                  artist: work.artist,
                  spotifyUrl: work.spotify_url,
                  youtubeUrl: work.youtube_url,
                },
              ])
            }
          >
            Escuchar desde el enlace
          </button>
        ) : null}
      </form>

      {setlistApp ? (
        <section className="card stack">
          <h2>Multitrack</h2>
          <p className="muted">Hasta 10 pistas de la misma canción. El volumen queda horizontal. Graves, medios y agudos van en columnas, con dos frecuencias cada uno.</p>
          <form className="form" onSubmit={separateStems}>
            <label>
              Separar un MP3 o WAV
              <input
                key={stemKey}
                type="file"
                accept="audio/mpeg,audio/wav,.mp3,.wav"
                onChange={(event) => setStemFile(event.target.files?.[0] ?? null)}
              />
            </label>
            <p className="muted">Music AI separa voz, bajo, batería, guitarra y el resto de instrumentos, y deja cada pista en este multitrack.</p>
            {!stemReady ? <p className="muted">Este espacio todavía no tiene la conexión de Music AI. Un admin la carga en <Link href="/grupos">Grupos</Link>. Si falta contratar el servicio, <a href="https://music.ai/dash/auth/signup" target="_blank" rel="noopener noreferrer">crea la cuenta en Music AI</a>.</p> : null}
            {stemStatus ? <p className="muted">{stemStatus}</p> : null}
            {stemError ? <p className="muted">{stemError}</p> : null}
            <button className="btn" type="submit" disabled={stemBusy || !stemReady || tracks.length >= 10}>
              {tracks.length >= 10 ? "Ya hay 10 pistas" : stemBusy ? "Separando…" : "Separar pistas"}
            </button>
          </form>
          <form className="form" onSubmit={accompany}>
            <h3>Sumar instrumento</h3>
            <p className="muted">Aiode escucha las pistas que ya están y genera batería, bajo o teclas que tocan junto a ellas. La toma original queda en su pista.</p>
            {!accompanyReady ? <p className="muted">Este espacio todavía no tiene la conexión de Aiode. Un admin la carga en <Link href="/grupos">Grupos</Link>. Si falta contratar el servicio, <a href="https://build.aiode.com/app/signup" target="_blank" rel="noopener noreferrer">crea la cuenta en Aiode</a>.</p> : null}
            <label>
              Instrumento
              <select value={accompanyInstrument} onChange={(event) => setAccompanyInstrument(event.target.value)}>
                <option value="drums">Batería</option>
                <option value="bass">Bajo</option>
                <option value="keys">Teclas</option>
              </select>
            </label>
            <label>
              Tempo
              <input value={accompanyTempo} onChange={(event) => setAccompanyTempo(event.target.value)} inputMode="numeric" />
            </label>
            {accompanyStatus ? <p className="muted">{accompanyStatus}</p> : null}
            {accompanyError ? <p className="muted">{accompanyError}</p> : null}
            <button className="btn" type="submit" disabled={accompanyBusy || !accompanyReady || tracks.length === 0 || tracks.length >= 10}>
              {tracks.length >= 10 ? "Ya hay 10 pistas" : tracks.length === 0 ? "Primero deja una pista" : accompanyBusy ? "Sumando…" : "Sumar instrumento"}
            </button>
          </form>
          <form className="form" onSubmit={saveRecording}>
            <h3>Grabar pista</h3>
            <p className="muted">Graba voz, guitarra u otro instrumento y déjala directo en este multitrack. Con audífonos, la toma queda más limpia si estás escuchando las otras pistas.</p>
            <label>
              Nombre de la pista grabada
              <input value={recordName} onChange={(event) => setRecordName(event.target.value)} placeholder="Voz, guitarra, bajo…" disabled={recording} />
            </label>
            <div className="row">
              {recording ? (
                <button className="danger" type="button" onClick={stopRecording}>Detener grabación</button>
              ) : (
                <button className="btn" type="button" onClick={() => void startRecording()} disabled={recordBusy || tracks.length >= 10}>
                  {tracks.length >= 10 ? "Ya hay 10 pistas" : "Grabar"}
                </button>
              )}
              <span className="muted">{recording ? `Grabando ${recordSeconds}s` : recordBlob ? `Toma lista · ${recordSeconds}s` : "Sin toma"}</span>
            </div>
            {recordUrl ? <audio controls src={recordUrl} /> : null}
            {recordError ? <p className="muted">{recordError}</p> : null}
            <button className="btn" type="submit" disabled={recordBusy || recording || !recordBlob || tracks.length >= 10}>
              {recordBusy ? "Guardando…" : "Guardar grabación"}
            </button>
          </form>
          <form className="form" onSubmit={uploadTrack}>
            <label>
              Nombre de la pista
              <input value={trackName} onChange={(event) => setTrackName(event.target.value)} placeholder="Voz, guitarra, bajo…" />
            </label>
            <label>
              Archivo de la pista
              <input
                key={trackKey}
                type="file"
                accept="audio/*,.mp3,.wav,.ogg,.m4a,.flac,.aac,.webm"
                onChange={(event) => setTrackFile(event.target.files?.[0] ?? null)}
              />
            </label>
            {trackError ? <p className="muted">{trackError}</p> : null}
            <button className="btn" type="submit" disabled={trackBusy || tracks.length >= 10}>
              {tracks.length >= 10 ? "Ya hay 10 pistas" : trackBusy ? "Subiendo…" : "Guardar pista"}
            </button>
          </form>
          {tracks.length > 0 ? (
            <button className="btn" type="button" onClick={() => playTracks()}>Reproducir multitrack</button>
          ) : null}
          <div className="list">
            {tracks.map((track) => (
              <article className="item" key={track.id}>
                <div>
                  <strong>{track.name}</strong>
                  <div className="muted">
                    {track.file_name} · {(track.byte_size / 1024).toFixed(0)} KB
                    {track.is_sample ? " · ejemplo" : ""}
                  </div>
                  <label className="track-volume">
                    Volumen {Math.round(track.volume * 100)}%
                    <input
                      type="range"
                      min={0}
                      max={150}
                      step={1}
                      value={Math.round(track.volume * 100)}
                      aria-label={`Volumen de ${track.name}`}
                      onChange={(event) => void saveTrack(track, { volume: Number(event.target.value) / 100 })}
                    />
                  </label>
                  <div className="track-faders">
                    {eqBands.map((band) => (
                      <label key={band.key}>
                        <span>{band.label}</span>
                        <input
                          type="range"
                          min={-12}
                          max={12}
                          step={1}
                          value={track[band.key]}
                          aria-label={`${band.label} de ${track.name}`}
                          onChange={(event) => void saveTrack(track, { [band.key]: Number(event.target.value) })}
                        />
                        <span>{track[band.key] > 0 ? `+${track[band.key]}` : track[band.key]} dB</span>
                      </label>
                    ))}
                  </div>
                </div>
                <div className="actions">
                  <button className="ghost" type="button" onClick={() => void saveTrack(track, { muted: !track.muted })}>
                    {track.muted ? "Activar" : "Silenciar"}
                  </button>
                  <button className="danger" type="button" onClick={() => void deleteTrack(track)}>Quitar</button>
                </div>
              </article>
            ))}
          </div>
        </section>
      ) : null}

      <form className="card form" onSubmit={upload}>
        <h2>Subir una versión</h2>
        <p className="muted">Demo, ensayo, acústica, en vivo u otra toma. Formatos: MP3, WAV, OGG, M4A, AAC, FLAC y WEBM, hasta 25 MB.</p>
        <label>
          Nombre de la versión
          <input value={name} onChange={(event) => setName(event.target.value)} placeholder="Ensayo del martes" />
        </label>
        <label>
          Archivo de audio
          <input
            key={fileKey}
            type="file"
            accept="audio/*,.mp3,.wav,.ogg,.m4a,.flac,.aac,.webm"
            onChange={(event) => setFile(event.target.files?.[0] ?? null)}
          />
        </label>
        {error ? <p className="muted">{error}</p> : null}
        <button className="btn" type="submit" disabled={busy}>{busy ? "Subiendo…" : "Guardar versión"}</button>
      </form>

      <div className="list">
        {work.versions.map((version) => (
          <article className="item" key={version.id}>
            <div>
              <strong>{version.name}</strong>
              <div className="muted">
                {version.file_name} · {(version.byte_size / 1024).toFixed(0)} KB
                {version.is_sample ? " · ejemplo" : ""}
              </div>
            </div>
            <button
              className="btn"
              type="button"
              onClick={() =>
                player.playQueue(
                  work.versions.map((item) => ({
                    versionId: item.id,
                    title: work.title,
                    versionName: item.name,
                    artist: work.artist,
                  })),
                  work.versions.findIndex((item) => item.id === version.id),
                )
              }
            >
              Escuchar
            </button>
          </article>
        ))}
      </div>
    </div>
  );
}
