import type { Metadata } from "next";
import { Inter } from "next/font/google";
import "../styles/globals.css";
import {Providers} from "./providers";
import ThemeToggle, {themeInitScript} from "@/components/shared/ThemeToggle";

const inter = Inter({ subsets: ["latin"] });

export const metadata: Metadata = {
  title: "Beacon",
  description: "A 2L Production",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    // "dark" is the server-rendered default; the init script swaps in the saved theme before paint, so the class
    // can legitimately differ from the server html on hydration.
    <html lang="en" className={"dark"} suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{__html: themeInitScript}}/>
      </head>
      <body className={inter.className}>
        <Providers>
          {children}
          <ThemeToggle/>
        </Providers>
      </body>
    </html>
  );
}
