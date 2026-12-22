import Head from 'next/head';
import Link from 'next/link';
import Logo from '@/components/ui/Logo';

export default function NotFoundPage() {
  return (
    <div className="ink-root paper-bg page-shell" style={{ display: 'flex', flexDirection: 'column' }}>
      <Head>
        <title>Page not found · Animephile</title>
      </Head>
      <div className="login-top">
        <Logo />
      </div>
      <main
        className="page-section"
        style={{ flex: 1, display: 'flex', flexDirection: 'column', justifyContent: 'center', alignItems: 'flex-start' }}
      >
        <div className="idx reveal" style={{ marginBottom: 12 }}>— ERROR 404 · LOST EPISODE</div>
        <h1 className="display reveal" style={{ fontSize: 'clamp(56px, 14vw, 150px)', lineHeight: 0.88, '--i': 1 }}>
          PAGE NOT <span className="accent">FOUND</span>
          <span className="jp" style={{ fontSize: '0.46em', marginLeft: '0.1em' }}>。</span>
        </h1>
        <p className="reveal" style={{ fontSize: 17, lineHeight: 1.5, color: 'var(--ink-2)', maxWidth: 460, margin: '24px 0 0', '--i': 2 }}>
          That page doesn&apos;t exist, or it moved. Head back and pick up where you left off.
        </p>
        <Link href="/" className="btn btn-primary btn-lg reveal" style={{ marginTop: 32, '--i': 3 }}>
          ← BACK TO ANIMEPHILE
        </Link>
      </main>
    </div>
  );
}
