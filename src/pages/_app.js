import Head from 'next/head';
import '@/styles/globals.css';
import { AuthProvider } from '@/lib/AuthContext';
import Toaster from '@/components/ui/Toaster';

export default function App({ Component, pageProps }) {
  return (
    <AuthProvider>
      <Head>
        <meta name="viewport" content="width=device-width, initial-scale=1" />
      </Head>
      <Component {...pageProps} />
      <Toaster />
    </AuthProvider>
  );
}
