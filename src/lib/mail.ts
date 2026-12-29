import net from "node:net";
import tls from "node:tls";

const FROM = "Mixolidia <usuarios@mixolidia.cl>";

type MailResult = { ok: true } | { ok: false; error: string };

function encodeHeader(value: string): string {
  return `=?UTF-8?B?${Buffer.from(value).toString("base64")}?=`;
}

function buildMessage(to: string, subject: string, text: string): string {
  const body = text.replace(/\r?\n/g, "\r\n");
  return [
    `From: ${FROM}`,
    `To: ${to}`,
    `Subject: ${encodeHeader(subject)}`,
    "MIME-Version: 1.0",
    "Content-Type: text/plain; charset=UTF-8",
    "Content-Transfer-Encoding: 8bit",
    "",
    body,
    "",
  ].join("\r\n");
}

function readResponse(socket: net.Socket): Promise<string> {
  return new Promise((resolve, reject) => {
    let buffer = "";
    const onData = (chunk: Buffer) => {
      buffer += chunk.toString("utf8");
      const lines = buffer.split(/\r?\n/).filter(Boolean);
      const last = lines.at(-1) ?? "";
      if (/^\d{3} /.test(last)) {
        socket.off("data", onData);
        socket.off("error", onError);
        resolve(buffer);
      }
    };
    const onError = (error: Error) => {
      socket.off("data", onData);
      reject(error);
    };
    socket.on("data", onData);
    socket.on("error", onError);
  });
}

async function command(socket: net.Socket, line: string, ok: number[]): Promise<string> {
  socket.write(`${line}\r\n`);
  const response = await readResponse(socket);
  const code = Number(response.slice(0, 3));
  if (!ok.includes(code)) throw new Error(response.trim() || "El correo no respondió.");
  return response;
}

function connect(host: string, port: number, secure: boolean): Promise<net.Socket> {
  return new Promise((resolve, reject) => {
    const socket = secure
      ? tls.connect({ host, port, servername: host }, () => resolve(socket))
      : net.connect({ host, port }, () => resolve(socket));
    socket.setTimeout(15000, () => {
      socket.destroy();
      reject(new Error("El servidor de correo no respondió."));
    });
    socket.once("error", reject);
  });
}

async function deliver(to: string, subject: string, text: string): Promise<void> {
  const host = process.env.MAIL_HOST?.trim() || "127.0.0.1";
  const port = Number(process.env.MAIL_PORT?.trim() || "25");
  const user = process.env.MAIL_USER?.trim() || "";
  const password = process.env.MAIL_PASSWORD ?? "";
  const secure = port === 465;
  let socket = await connect(host, port, secure);
  try {
    await readResponse(socket);
    let ehlo = await command(socket, "EHLO mixolidia.cl", [250]);
    if (!secure && port !== 25 && /STARTTLS/i.test(ehlo)) {
      await command(socket, "STARTTLS", [220]);
      socket = await new Promise<tls.TLSSocket>((resolve, reject) => {
        const upgraded = tls.connect({ socket, servername: host }, () => resolve(upgraded));
        upgraded.once("error", reject);
      });
      ehlo = await command(socket, "EHLO mixolidia.cl", [250]);
    }
    if (user && password) {
      await command(socket, "AUTH LOGIN", [334]);
      await command(socket, Buffer.from(user).toString("base64"), [334]);
      await command(socket, Buffer.from(password).toString("base64"), [235]);
    }
    await command(socket, "MAIL FROM:<usuarios@mixolidia.cl>", [250]);
    await command(socket, `RCPT TO:<${to}>`, [250, 251]);
    await command(socket, "DATA", [354]);
    socket.write(`${buildMessage(to, subject, text)}\r\n.\r\n`);
    const accepted = await readResponse(socket);
    if (!accepted.startsWith("250")) throw new Error(accepted.trim());
    await command(socket, "QUIT", [221]);
  } finally {
    socket.end();
  }
}

export async function sendMail(to: string, subject: string, text: string): Promise<MailResult> {
  if (process.env.MAIL_DEV_ECHO === "1") {
    console.log(`[mixolidia-mail] to=${to} subject=${subject}\n${text}`);
  }
  if (process.env.NODE_ENV !== "production" && !process.env.MAIL_HOST?.trim()) {
    return { ok: true };
  }
  try {
    await deliver(to, subject, text);
    return { ok: true };
  } catch (error) {
    const message = error instanceof Error ? error.message : "No se pudo enviar el correo.";
    console.error("[mixolidia-mail]", message);
    return { ok: false, error: "No se pudo enviar el correo." };
  }
}
