import Link from "next/link";

export default function PendingPage() {
  return (
    <section className="card stack">
      <h1>Cuenta en revisión</h1>
      <p>Tu solicitud quedó creada. El superadmin tiene que aprobarla antes de que puedas entrar. Te avisaremos al correo.</p>
      <Link className="ghost" href="/">Volver al inicio</Link>
    </section>
  );
}
