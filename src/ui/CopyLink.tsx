import { useState } from 'react';

/** Copies a link. If the browser refuses, shows the link to copy by hand. */
export function CopyLink({ url, to }: { url: string; to: 'deal' | 'puzzle' }) {
  const [state, setState] = useState<'idle' | 'copied' | 'manual'>('idle');
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(url);
      setState('copied');
    } catch {
      setState('manual'); // no permission, or not a secure page
    }
  };
  return (
    <div className="copy-link">
      <button type="button" onClick={() => void copy()}>
        Copy link to this {to}
      </button>
      <span role="status">{state === 'copied' && 'Link copied'}</span>
      {state === 'manual' && (
        <input
          aria-label={`Link to this ${to}`}
          readOnly
          value={url}
          onFocus={(e) => e.target.select()}
        />
      )}
    </div>
  );
}
