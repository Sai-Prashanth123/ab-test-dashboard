import { useId } from 'react';

export default function FileInput({ onFile }: { onFile: (f: File) => void }) {
  const id = useId();
  return (
    <span className="file-input">
      <label htmlFor={id} className="btn">Load CSV / JSON…</label>
      <input
        id={id}
        type="file"
        accept=".csv,.json,text/csv,application/json"
        className="visually-hidden-input"
        onChange={(e) => {
          const f = e.target.files?.[0];
          if (f) onFile(f);
          e.target.value = '';
        }}
      />
    </span>
  );
}
