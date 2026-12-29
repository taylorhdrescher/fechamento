import type { Metadata } from "next";
import { Portal } from "./portal";

export const metadata: Metadata = {
  title: "Minhas sessões",
  robots: { index: false, follow: false },
  referrer: "no-referrer",
};

export default async function PaginaPortal({ params }: PageProps<"/p/[token]">) {
  const { token } = await params;
  return <Portal token={token} />;
}
