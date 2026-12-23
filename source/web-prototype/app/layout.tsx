import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "Athletica AI · Тренировки и прогресс",
  description: "Планируйте занятия, выбирайте упражнения и записывайте результаты в зале, бассейне, на велосипеде и на площадке.",
  icons: {
    icon: "/favicon.svg",
    shortcut: "/favicon.svg",
  },
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="ru">
      <body className="antialiased">{children}</body>
    </html>
  );
}
