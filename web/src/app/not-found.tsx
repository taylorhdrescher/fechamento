import Link from "next/link";

export default function NaoEncontrado() {
  return (
    <div className="grid min-h-dvh place-items-center px-6 text-center">
      <div>
        <p className="font-display text-8xl">404</p>
        <p className="mt-2 text-muted">Esta página não existe.</p>
        <Link href="/" className="mt-6 inline-block rounded-full bg-ink px-5 py-2.5 text-sm font-medium text-paper">
          Voltar ao início
        </Link>
      </div>
    </div>
  );
}
