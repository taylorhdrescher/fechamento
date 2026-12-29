/** Logotipo: um recibo com a borda serrilhada e um "check". */
export function Marca({ className = "" }: { className?: string }) {
  return (
    <span className={`inline-flex items-center gap-2 ${className}`}>
      <svg viewBox="0 0 32 32" className="size-7" aria-hidden>
        <path d="M7 3h18v26l-3-2-3 2-3-2-3 2-3-2-3 2V3Z" fill="#0f1f1a" />
        <path d="M11.5 15.5l3 3 6-7" fill="none" stroke="#d7f36a" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round" />
      </svg>
      <span className="font-display text-[26px] leading-none tracking-tight">Fechamento</span>
    </span>
  );
}
