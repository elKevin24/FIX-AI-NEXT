import type { Metadata } from 'next';
import DesignSystemClient from './DesignSystemClient';

export const metadata: Metadata = {
  title: 'Design System',
  description:
    'Catálogo interactivo del sistema de diseño de FIX Workshop: tokens semánticos, tipografía, primitivos accesibles y tablas de datos.',
};

export default function DesignSystemPage() {
  return <DesignSystemClient />;
}
