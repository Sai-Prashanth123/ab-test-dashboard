import FileInput from './FileInput';

interface Props {
  fileName: string;
  isDemo: boolean;
  dates: string[];
  onFile: (f: File) => void;
}

export default function Header({ fileName, isDemo, dates, onFile }: Props) {
  const range =
    dates.length > 0
      ? `${dates[0]} → ${dates[dates.length - 1]} (${dates.length.toLocaleString('en-US')} ${dates.length === 1 ? 'day' : 'days'} with data)`
      : 'No dates in data (totals only)';
  return (
    <header className="header">
      <div>
        <h1>A/B Test Results</h1>
        <p className="meta">
          {isDemo ? (
            <span className="badge badge-demo" title="Seeded, generated data. Not real results.">DEMO DATA</span>
          ) : (
            <span className="badge">Source</span>
          )}{' '}
          <span>{fileName}</span>
          <span aria-hidden="true"> · </span>
          <span>{range}</span>
        </p>
      </div>
      <FileInput onFile={onFile} />
    </header>
  );
}
