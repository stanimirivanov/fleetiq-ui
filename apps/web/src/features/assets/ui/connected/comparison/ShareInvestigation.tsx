import { createSignal, Show } from 'solid-js';
import {
  type ComparisonQuery,
  comparisonHref,
} from '../../../model/comparison-query';
import { metadataButtonClass, metadataInputClass } from '../MetadataPanel';

export function ShareInvestigation(props: { query: ComparisonQuery }) {
  return (
    <Show when={comparisonHref(props.query)} keyed>
      {(href) => <CopyLink url={new URL(href, window.location.origin).href} />}
    </Show>
  );
}

function CopyLink(props: { url: string }) {
  const [status, setStatus] = createSignal<
    'idle' | 'pending' | 'copied' | 'manual'
  >('idle');
  async function copy() {
    setStatus('pending');
    try {
      await navigator.clipboard.writeText(props.url);
      setStatus('copied');
    } catch {
      setStatus('manual');
    }
  }
  return (
    <div class="grid min-w-0 gap-2 text-xs">
      <p class="text-muted">
        The link contains tenant and asset IDs. Recipients need their own
        access. They reopen the first pages and may see newer interpretations.
      </p>
      <div class="flex flex-wrap items-center gap-2">
        <button
          class={metadataButtonClass}
          type="button"
          disabled={status() === 'pending'}
          onClick={copy}
        >
          Copy investigation link
        </button>
        <p role="status">
          {status() === 'copied'
            ? 'Investigation link copied.'
            : status() === 'manual'
              ? 'Clipboard unavailable. Select and copy the link below.'
              : ''}
        </p>
      </div>
      <Show when={status() === 'manual'}>
        <label class="grid min-w-0 gap-1">
          Investigation link
          <input
            class={metadataInputClass}
            readOnly
            value={props.url}
            onFocus={(e) => e.currentTarget.select()}
          />
        </label>
      </Show>
    </div>
  );
}
