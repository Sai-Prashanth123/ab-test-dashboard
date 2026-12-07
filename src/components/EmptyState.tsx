import type { ReactNode } from 'react';
import FileInput from './FileInput';

interface Props {
  title: string;
  message: string;
  onFile: (f: File) => void;
  children?: ReactNode;
}

export default function EmptyState({ title, message, onFile, children }: Props) {
  return (
    <main className="page">
      <section className="empty" role="alert">
        <h1>{title}</h1>
        <p>{message}</p>
        <p className="muted">
          Expected columns: <code>variant, visitors, orders, revenue</code> (required) and optionally{' '}
          <code>date, add_to_carts, checkouts, refunds, refund_amount, rebills</code>.
        </p>
        <FileInput onFile={onFile} />
      </section>
      {children}
    </main>
  );
}
