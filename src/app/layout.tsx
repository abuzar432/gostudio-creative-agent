import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "GoStudio Agent — AI Creative Studio",
  description:
    "Describe what you want to create or edit, attach references, answer the agent's questions, and generate images and videos with the fal Agent SDK.",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en" className="dark">
      <body className="bg-[var(--bg)] text-[var(--text)] antialiased">
        {children}
      </body>
    </html>
  );
}
