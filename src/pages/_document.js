import { Html, Head, Main, NextScript } from 'next/document';

export default function Document() {
  return (
    <Html lang="en">
      <Head>
        <meta
          name="description"
          content="Follow the anime you love and get an email the moment a new episode airs."
        />
        <meta name="theme-color" content="#f4efe6" />
        <link rel="preconnect" href="https://fonts.googleapis.com" />
        <link rel="preconnect" href="https://fonts.gstatic.com" crossOrigin="anonymous" />
        {/* Cover art is served from MyAnimeList's CDN. */}
        <link rel="preconnect" href="https://cdn.myanimelist.net" />
        {/* Only the weights the UI uses: every extra Noto Serif JP weight adds
            ~125 @font-face rules to each page. */}
        <link
          href="https://fonts.googleapis.com/css2?family=Anton&family=Inter+Tight:wght@400;500;600;700&family=JetBrains+Mono:wght@400;500;700&family=Noto+Serif+JP:wght@400;700&display=swap"
          rel="stylesheet"
        />
      </Head>
      <body>
        <Main />
        <NextScript />
      </body>
    </Html>
  );
}
