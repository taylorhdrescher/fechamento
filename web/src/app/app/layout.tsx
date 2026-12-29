import type { Metadata } from "next";
import { Casca } from "./casca";

export const metadata: Metadata = { title: "Painel", robots: { index: false, follow: false } };

export default function AreaLogada({ children }: LayoutProps<"/app">) {
  return <Casca>{children}</Casca>;
}
