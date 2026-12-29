import Link from "next/link";

const features = [
  { color: "blue", title: "Tu biblioteca", text: "Guarda canciones propias, con artista y estilo, y varias versiones de cada una." },
  { color: "magenta", title: "Playlists y setlists", text: "Arma lo que quieres escuchar y el orden del show, con notas para el escenario." },
  { color: "orange", title: "Karaoke", text: "Canta sobre la pista o usa la letra como ayuda de memoria, con las mismas canciones y playlists." },
  { color: "teal", title: "Workflows y bandas", text: "Un workflow funciona como grupo familiar. Una banda reúne a quienes tocan juntos. También puedes usar Mixolidia solo." },
  { color: "orange", title: "Entrada con tu correo", text: "Puedes entrar con tu clave o pedir un código de acceso que Mixolidia envía a tu correo." },
];

export function Landing() {
  return (
    <div className="stack landing">
      <section className="card hero-card">
        <p className="kicker-home">Música propia</p>
        <h1>Escucha, ensaya y sube al escenario con tus versiones.</h1>
        <p className="lede-home">
          Mixolidia es para músicos que quieren su repertorio a mano: archivos propios, enlaces oficiales de Spotify o YouTube cuando todavía no hay audio, y el setlist del vivo.
        </p>
        <div className="row">
          <Link className="btn" href="/crear-cuenta">Crear cuenta</Link>
          <Link className="ghost" href="/entrar">Entrar</Link>
        </div>
      </section>
      <div className="feature-grid">
        {features.map((feature) => (
          <article className={`card feature feature-${feature.color}`} key={feature.title}>
            <h2>{feature.title}</h2>
            <p>{feature.text}</p>
          </article>
        ))}
      </div>
      <section className="card">
        <h2>Cómo se entra</h2>
        <p>
          Creas tu cuenta y el superadmin la aprueba. Después entras y pasas a tu biblioteca. Si olvidas la clave, te enviamos un enlace. Si prefieres no usar clave, te enviamos un código de acceso al correo.
        </p>
        <p className="muted">Los líderes de un workflow o de una banda invitan a las demás personas. Siempre queda al menos un admin.</p>
      </section>
    </div>
  );
}
