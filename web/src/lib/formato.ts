/** Formatação em português. Dinheiro chega em centavos (inteiros). */

const reais = new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL" });

export const brl = (centavos: number) => reais.format(centavos / 100);

export const brlCurto = (centavos: number) =>
  centavos >= 1_000_00 ? `R$ ${(centavos / 100_000).toLocaleString("pt-BR", { maximumFractionDigits: 1 })} mil` : brl(centavos);

/** "180,50" ou "180.5" -> 18050. Retorna null se não for número. */
export function paraCentavos(texto: string): number | null {
  const limpo = texto.replace(/[^\d,.-]/g, "").trim();
  if (!limpo) return null;
  const normal = limpo.includes(",") ? limpo.replace(/\./g, "").replace(",", ".") : limpo;
  const valor = Number(normal);
  return Number.isFinite(valor) && valor >= 0 ? Math.round(valor * 100) : null;
}

export const centavosParaTexto = (c: number) => (c ? (c / 100).toFixed(2).replace(".", ",") : "");

const maiuscula = (t: string) => t.charAt(0).toUpperCase() + t.slice(1);

// Datas da API: "2027-01-15" (dia) ou "2027-01-15T14:00:00" (horário local, sem fuso).
export const dia = (iso: string) => new Date(iso.length === 10 ? `${iso}T12:00:00` : iso);

export const dataCurta = (iso: string) => dia(iso).toLocaleDateString("pt-BR", { day: "2-digit", month: "2-digit" });
export const dataLonga = (iso: string) => maiuscula(dia(iso).toLocaleDateString("pt-BR", { weekday: "long", day: "numeric", month: "long" }));
export const hora = (iso: string) => dia(iso).toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit" });
export const semana = (iso: string) => dia(iso).toLocaleDateString("pt-BR", { weekday: "short" }).replace(".", "");

export function nomeMes(mes: string, curto = false) {
  const [a, m] = mes.split("-").map(Number);
  const texto = new Date(a, m - 1, 1).toLocaleDateString("pt-BR", curto ? { month: "short" } : { month: "long", year: "numeric" });
  return maiuscula(curto ? texto.replace(".", "") : texto);
}

/** Data local em ISO sem fuso: 2027-01-15T14:00:00 */
export function isoLocal(d: Date) {
  const p = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}T${p(d.getHours())}:${p(d.getMinutes())}:00`;
}

export const isoDia = (d: Date) => isoLocal(d).slice(0, 10);

export function mesAtual(deslocamento = 0) {
  const d = new Date();
  d.setDate(1);
  d.setMonth(d.getMonth() + deslocamento);
  return isoDia(d).slice(0, 7);
}

export function somarMes(mes: string, n: number) {
  const [a, m] = mes.split("-").map(Number);
  const d = new Date(a, m - 1 + n, 1);
  return isoDia(d).slice(0, 7);
}

export const MODELOS: Record<string, string> = { por_sessao: "Por sessão", pacote: "Pacote", mensal: "Mensal" };

export function iniciais(nome: string) {
  // Ignora títulos como "Dr." e "Dra." nas iniciais.
  const partes = nome.trim().replace(/^dra?\.?\s+/i, "").split(/\s+/);
  return ((partes[0]?.[0] ?? "") + (partes.length > 1 ? partes.at(-1)![0] : "")).toUpperCase();
}

export function linkWhatsApp(telefone: string, texto: string) {
  const digitos = telefone.replace(/\D/g, "");
  const numero = digitos.length <= 11 ? `55${digitos}` : digitos;
  return `https://wa.me/${numero}?text=${encodeURIComponent(texto)}`;
}
