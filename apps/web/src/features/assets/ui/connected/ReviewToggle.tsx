import { createSignal, type JSX, Show, Suspense } from 'solid-js';
import { metadataButtonClass } from './MetadataPanel';

export function ReviewToggle(props: {
  label: string;
  children: (cancel: () => void) => JSX.Element;
}) {
  const [expanded, setExpanded] = createSignal(false);
  let trigger: HTMLButtonElement | undefined;
  const cancel = () => {
    setExpanded(false);
    trigger?.focus();
  };
  return (
    <div class="grid min-w-0 justify-items-start gap-3">
      <button
        type="button"
        ref={trigger}
        class={metadataButtonClass}
        aria-expanded={expanded()}
        onClick={() => setExpanded(!expanded())}
      >
        {props.label}
      </button>
      <Show when={expanded()}>
        <Suspense fallback={<p role="status">Loading comparison…</p>}>
          {props.children(cancel)}
        </Suspense>
      </Show>
    </div>
  );
}
