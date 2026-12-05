import { notFound } from 'next/navigation';
import DesignSystemClient from './DesignSystemClient';

export default function DesignSystemPage() {
  if (process.env.NODE_ENV === 'production') {
    notFound();
  }

  return (
    <main id="main-content" tabIndex={-1}>
      <DesignSystemClient />
    </main>
  );
}
