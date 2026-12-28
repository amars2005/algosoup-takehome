import type { Metadata } from "next";
import { Archivo } from "next/font/google";
import "./globals.css";

const archivo = Archivo({ subsets: ["latin"], axes: ["wdth"], variable: "--font-archivo" });

export const metadata: Metadata = {
  title: { default: "Deposit disputes", template: "%s | Deposit disputes" },
  description: "Landlords and tenants agree tenancy deposit deductions, one item at a time.",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="en-GB" className={archivo.variable}>
      <body className="flex min-h-dvh flex-col font-sans">
        {children}
        <footer className="mx-auto mt-auto w-full max-w-[1120px] px-4 pt-12 pb-8 text-sm text-soft">
          Deposit disputes is not a deposit protection scheme and never holds or moves your money.
        </footer>
      </body>
    </html>
  );
}
