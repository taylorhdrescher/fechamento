import type { Metadata, Viewport } from "next";
import { Geist, Geist_Mono, Instrument_Serif } from "next/font/google";
import { MotionProvider } from "@/components/motion-provider";
import { Toaster } from "@/components/toast";
import "./globals.css";

const geistSans = Geist({ variable: "--font-geist-sans", subsets: ["latin"] });
const geistMono = Geist_Mono({ variable: "--font-geist-mono", subsets: ["latin"] });
const instrumentSerif = Instrument_Serif({
  variable: "--font-instrument-serif",
  subsets: ["latin"],
  weight: "400",
  style: ["normal", "italic"],
});

export const metadata: Metadata = {
  title: { default: "Fechamento · o financeiro do consultório", template: "%s · Fechamento" },
  description:
    "Sessões, faltas, cobrança por Pix e o fechamento do mês com o Receita Saúde, num lugar só. Para psicólogos e terapeutas autônomos.",
};

export const viewport: Viewport = { themeColor: "#f5f2ea" };

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="pt-BR" className={`${geistSans.variable} ${geistMono.variable} ${instrumentSerif.variable} h-full antialiased`}>
      <body className="min-h-full">
        <MotionProvider>
          <Toaster>{children}</Toaster>
        </MotionProvider>
      </body>
    </html>
  );
}
