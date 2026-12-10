import { notFound } from 'next/navigation';

export default async function LocalAdminPage() {
  if (process.env.NODE_ENV !== 'development') notFound();
  const { LocalAdmin } = await import('@/components/LocalAdmin');
  return <LocalAdmin />;
}
