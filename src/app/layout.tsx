import type { Metadata } from 'next';
import { Plus_Jakarta_Sans, DM_Sans, JetBrains_Mono } from 'next/font/google';
import './globals.css';
import { Toaster } from '@/components/ui/toaster';
import { Providers } from '@/components/Providers';
import { NuqsAdapter } from 'nuqs/adapters/next';

const plusJakarta = Plus_Jakarta_Sans({
  subsets: ['latin'],
  weight: ['400', '500', '600', '700'],
  variable: '--font-display',
});

const dmSans = DM_Sans({
  subsets: ['latin'],
  weight: ['400', '500', '600', '700'],
  variable: '--font-body',
});

const jetbrainsMono = JetBrains_Mono({
  subsets: ['latin'],
  weight: ['400', '500', '600'],
  variable: '--font-mono',
});

export const metadata: Metadata = {
  title: 'CORTEX Harness',
  description:
    'Unified AI Operating System shell combining multi-provider chat, agent runtime, Second Brain vault, LLM Wiki, knowledge graph, and workflow automation.',
  openGraph: {
    title: 'CORTEX Harness',
    description:
      'Unified AI Operating System shell combining multi-provider chat, agent runtime, Second Brain vault, LLM Wiki, knowledge graph, and workflow automation.',
    type: 'website',
  },
  twitter: {
    card: 'summary_large_image',
    title: 'CORTEX Harness',
    description:
      'Unified AI Operating System shell combining multi-provider chat, agent runtime, Second Brain vault, LLM Wiki, knowledge graph, and workflow automation.',
  },
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html
      lang="en"
      className={`${plusJakarta.variable} ${dmSans.variable} ${jetbrainsMono.variable}`}
      suppressHydrationWarning
    >
      <body
        className="bg-zinc-50 text-zinc-900 dark:bg-zinc-950 dark:text-zinc-100 antialiased selection:bg-emerald-500/20"
        suppressHydrationWarning
      >
        <Providers>
          <NuqsAdapter>{children}</NuqsAdapter>
        </Providers>
        <a href="/knowledge" className="fixed bottom-4 right-4 z-50 bg-cyan-600 text-white px-4 py-2 rounded-full shadow-lg hover:bg-cyan-700 transition">Knowledge Graph</a>
        <Toaster />
      </body>
    </html>
  );
}
