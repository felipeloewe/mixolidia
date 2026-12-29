export type StudioMemory = {
  idea: string;
  lyrics: string;
  style: string;
  likes: string;
  help: string;
};

export function emptyMemory(): StudioMemory {
  return { idea: "", lyrics: "", style: "", likes: "", help: "" };
}

export function clipMemory(input: Partial<StudioMemory>): StudioMemory {
  return {
    idea: (input.idea ?? "").trim().slice(0, 2000),
    lyrics: (input.lyrics ?? "").trim().slice(0, 8000),
    style: (input.style ?? "").trim().slice(0, 160),
    likes: (input.likes ?? "").trim().slice(0, 2000),
    help: (input.help ?? "").trim().slice(0, 2000),
  };
}

function labeled(message: string, labels: string[]): string | null {
  const pattern = new RegExp(`^(?:${labels.join("|")})\\s*[:\\-]\\s*([\\s\\S]+)$`, "i");
  const match = pattern.exec(message.trim());
  return match?.[1]?.trim() || null;
}

export function applyMessage(memory: StudioMemory, message: string): { memory: StudioMemory; changed: string[] } {
  const next = { ...memory };
  const changed: string[] = [];
  const idea = labeled(message, ["idea"]);
  const lyrics = labeled(message, ["letra", "letras"]);
  const style = labeled(message, ["estilo"]);
  const likes = labeled(message, ["nos gusta", "me gusta", "gusta"]);
  const help = labeled(message, ["ayuda", "necesitamos ayuda", "necesito ayuda"]);
  if (idea) {
    next.idea = idea.slice(0, 2000);
    changed.push("idea");
  }
  if (lyrics) {
    next.lyrics = lyrics.slice(0, 8000);
    changed.push("letra");
  }
  if (style) {
    next.style = style.slice(0, 160);
    changed.push("estilo");
  }
  if (likes) {
    next.likes = likes.slice(0, 2000);
    changed.push("lo que nos gusta");
  }
  if (help) {
    next.help = help.slice(0, 2000);
    changed.push("dónde necesitamos ayuda");
  }
  return { memory: next, changed };
}

export function studioReply(memory: StudioMemory, trackNames: string[], changed: string[]): string {
  const lines: string[] = [];
  if (changed.length > 0) lines.push(`Guardé ${changed.join(", ")}.`);
  else lines.push("Lo dejé anotado en esta conversación.");

  const missing: string[] = [];
  if (!memory.idea) missing.push("la idea");
  if (!memory.lyrics) missing.push("la letra");
  if (!memory.style) missing.push("el estilo");
  if (!memory.likes) missing.push("lo que les gusta");
  if (!memory.help) missing.push("dónde necesitan ayuda");
  if (missing.length > 0) lines.push(`Todavía falta ${missing.join(", ")}.`);
  else lines.push("La memoria de esta canción ya tiene idea, letra, estilo, lo que les gusta y dónde necesitan ayuda.");

  if (trackNames.length === 0) {
    lines.push("Cuando graben o suban una pista, por ejemplo una guitarra, se le pueden sumar batería, bajo o teclas sin reemplazar esa toma.");
  } else {
    lines.push(`En el multitrack están: ${trackNames.join(", ")}. Para sumar otro instrumento junto a esas pistas, usa Sumar instrumento.`);
  }
  lines.push("Si esta versión del texto les gusta, guárdala con Guardar esta versión.");
  return lines.join(" ");
}
