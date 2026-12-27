import { useState } from 'react';
import { type Deal, dealUrl } from './dealLink';

/** Copies a link to this deal. If the browser refuses, shows the link to copy by hand. */
export function CopyDealLink({ deal }: { deal: Deal }) {
  const [state, setState] = useState<'idle' | 'copied' | 'manual'>('idle');
  const url = dealUrl(deal);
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
        Copy link to this deal
      </button>
      <span role="status">{state === 'copied' && 'Link copied'}</span>
      {state === 'manual' && (
        <input
          aria-label="Link to this deal"
          readOnly
          value={url}
          onFocus={(e) => e.target.select()}
        />
      )}
    </div>
  );
}
