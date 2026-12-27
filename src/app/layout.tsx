import type { Metadata } from "next";
import { Space_Grotesk, Doto } from "next/font/google";
import "./globals.css";
import GlassNavbar from "@/components/ui/glass-navbar";
import { ThemeProvider } from "@/components/ThemeProvider";
import { AuthProvider } from "@/components/AuthProvider";

const spaceGrotesk = Space_Grotesk({
  subsets: ["latin"],
  variable: '--font-space-grotesk',
  display: 'swap',
});

const doto = Doto({
  subsets: ["latin"],
  variable: '--font-doto',
  display: 'swap',
});

export const metadata: Metadata = {
  title: "AI Morning Brief",
  description: "Your daily personalized AI & Tech briefing.",
};

const themeInitScript = `
(function() {
  try {
    var saved = localStorage.getItem('ai-brief-theme');
    var theme = (saved === 'light' || saved === 'dark') ? saved : 'dark';
    document.documentElement.dataset.theme = theme;
    document.documentElement.style.colorScheme = theme;
  } catch (e) {
    document.documentElement.dataset.theme = 'dark';
  }
})();
`;

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en" data-theme="dark" suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: themeInitScript }} />
      </head>
      <body className={`${spaceGrotesk.variable} ${doto.variable} bg-background text-foreground antialiased selection:bg-sage/30`}>
        <ThemeProvider>
          <AuthProvider>
            <GlassNavbar
              logo="AI Morning Brief"
              navItems={["Home", "Saved", "Archive"]}
              showLogo={true}
            />

            <div className="pb-16 md:pb-0">
              {children}
            </div>
          </AuthProvider>
        </ThemeProvider>
      </body>
    </html>
  );
}
