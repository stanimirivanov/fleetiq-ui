import { useNavigate } from '@solidjs/router';
import { createSignal, Show } from 'solid-js';
import type { ComparisonDraft } from '../../../model/comparison-query';
import { metadataButtonClass } from '../MetadataPanel';
import { ReviewToggle } from '../ReviewToggle';
import { ComparisonEditor } from './ComparisonEditor';

export function ComparisonLauncher(props: {
  initial: ComparisonDraft;
  switchRequired?: boolean;
  label: string;
  deny: () => void;
}) {
  return (
    <ReviewToggle label={props.label}>
      {(cancel) => <ComparisonSettings {...props} cancel={cancel} />}
    </ReviewToggle>
  );
}

export function ComparisonSettings(props: {
  initial: ComparisonDraft;
  switchRequired?: boolean;
  deny: () => void;
  cancel: () => void;
}) {
  const [confirmed, confirm] = createSignal(false);
  return (
    <>
      <Show when={props.switchRequired && !confirmed()}>
        <p role="status" class="text-sm">
          Comparison reads hot history only. Applying it leaves the current
          summary or archive review.
        </p>
        <div class="flex flex-wrap gap-2">
          <button
            type="button"
            class={metadataButtonClass}
            onClick={() => confirm(true)}
          >
            Switch to hot history
          </button>
          <button
            type="button"
            class={metadataButtonClass}
            onClick={props.cancel}
          >
            Cancel
          </button>
        </div>
      </Show>
      <Show
        when={(!props.switchRequired || confirmed()) && props.initial}
        keyed
      >
        {(draft) => {
          const navigate = useNavigate();
          return (
            <div class="w-full min-w-0">
              <ComparisonEditor
                initial={draft}
                deny={props.deny}
                cancel={props.cancel}
                apply={(target) => {
                  props.cancel();
                  navigate(target);
                }}
              />
            </div>
          );
        }}
      </Show>
    </>
  );
}
