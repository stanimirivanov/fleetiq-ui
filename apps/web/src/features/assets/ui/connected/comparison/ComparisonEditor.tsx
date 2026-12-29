import { createSignal, For, Show } from 'solid-js';
import {
  type ComparisonDraft,
  comparisonHref,
  editComparison,
} from '../../../model/comparison-query';
import { validHistoryWindow } from '../../../model/property-evidence';
import { metadataButtonClass } from '../MetadataPanel';
import { ComparisonWindow, instant } from './ComparisonWindow';
import { SignalLookup } from './SignalLookup';

export function ComparisonEditor(props: {
  initial: ComparisonDraft;
  apply: (href: string) => void;
  cancel: () => void;
  deny: () => void;
}) {
  const [draft, setDraft] = createSignal(props.initial);
  const [issue, setIssue] = createSignal('');
  const edit = (change: Parameters<typeof editComparison>[1]) => {
    const next = editComparison(draft(), change);
    if (next) setDraft(next);
    setIssue(next ? '' : 'Select a different numeric signal.');
  };
  const bounds = () => ({
    start: instant(draft().start),
    end: instant(draft().end),
  });
  const href = () => comparisonHref({ ...draft(), ...bounds() });
  return (
    <section
      aria-label="Comparison settings"
      class="grid min-w-0 gap-4 rounded-panel border border-outline bg-surface p-4"
    >
      <h2 class="text-sm font-semibold">
        Signals · {draft().series.length} of 4
      </h2>
      <ol class="grid gap-2">
        <For each={draft().series}>
          {(ref, index) => {
            const name = `${ref[0]} ${ref[1]} v${ref[2]}`;
            return (
              <li class="flex flex-wrap items-center gap-2">
                <span class="min-w-0 flex-1 break-all text-sm">{name}</span>
                <button
                  type="button"
                  class={metadataButtonClass}
                  aria-label={`Move ${name} up`}
                  disabled={index() === 0}
                  onClick={() =>
                    edit({ kind: 'move', index: index(), to: index() - 1 })
                  }
                >
                  Up
                </button>
                <button
                  type="button"
                  class={metadataButtonClass}
                  aria-label={`Move ${name} down`}
                  disabled={index() === draft().series.length - 1}
                  onClick={() =>
                    edit({ kind: 'move', index: index(), to: index() + 1 })
                  }
                >
                  Down
                </button>
                <button
                  type="button"
                  class={metadataButtonClass}
                  aria-label={`Remove ${name}`}
                  onClick={() => edit({ kind: 'remove', index: index() })}
                >
                  Remove
                </button>
              </li>
            );
          }}
        </For>
      </ol>
      <Show
        when={draft().series.length < 4}
        fallback={
          <p role="status">Four signals selected. Remove one to add another.</p>
        }
      >
        <SignalLookup
          tenantId={draft().tenantId}
          root={draft().rootAssetId}
          add={(signal) => edit({ kind: 'add', signal })}
          deny={props.deny}
        />
      </Show>
      <Show when={issue()}>
        <p role="alert">{issue()}</p>
      </Show>
      <ComparisonWindow
        start={draft().start}
        end={draft().end}
        change={(start, end) => setDraft({ ...draft(), start, end })}
      />
      <Show when={draft().series.length < 2}>
        <p role="status">Choose two to four numeric signals.</p>
      </Show>
      <Show
        when={
          draft().series.length >= 2 &&
          validHistoryWindow(bounds().start, bounds().end) &&
          !href()
        }
      >
        <p role="alert">
          The link exceeds 4096 bytes or has an invalid selection. Choose fewer
          signals.
        </p>
      </Show>
      <div class="flex flex-wrap gap-2">
        <button
          type="button"
          class={metadataButtonClass}
          disabled={!href()}
          onClick={() => {
            const target = href();
            if (target) props.apply(target);
          }}
        >
          Apply comparison
        </button>
        <button
          type="button"
          class={metadataButtonClass}
          onClick={props.cancel}
        >
          Cancel
        </button>
      </div>
    </section>
  );
}
