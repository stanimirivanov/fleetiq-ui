import { For, Show } from 'solid-js';
import {
  evidenceTime,
  isMillis,
  validHistoryWindow,
} from '../../../model/property-evidence';
import { metadataButtonClass, metadataInputClass } from '../MetadataPanel';

export function instant(text: string) {
  if (isMillis(text) && text !== '-0') return text;
  const ms = Date.parse(text);
  return Number.isFinite(ms) && new Date(ms).toISOString() === text
    ? String(ms)
    : '';
}
export function ComparisonWindow(props: {
  start: string;
  end: string;
  change: (start: string, end: string) => void;
}) {
  const start = () => instant(props.start),
    end = () => instant(props.end);
  function preset(hours: number) {
    const fixedEnd = end();
    if (fixedEnd)
      props.change(
        String(BigInt(fixedEnd) - BigInt(hours) * 3600000n),
        fixedEnd,
      );
  }
  return (
    <fieldset class="grid min-w-0 gap-2 text-xs">
      <legend class="mb-2 font-semibold">
        Event time · UTC or Unix milliseconds
      </legend>
      <div class="grid min-w-0 gap-2 md:grid-cols-2">
        <label class="grid min-w-0 gap-1">
          Start (inclusive)
          <input
            class={metadataInputClass}
            value={props.start}
            onInput={(e) => props.change(e.currentTarget.value, props.end)}
            maxlength={27}
          />
        </label>
        <label class="grid min-w-0 gap-1">
          End (exclusive)
          <input
            class={metadataInputClass}
            value={props.end}
            onInput={(e) => props.change(props.start, e.currentTarget.value)}
            maxlength={27}
          />
        </label>
      </div>
      <div class="flex flex-wrap items-center gap-2">
        Ending at the selected time
        <For each={[1, 6, 24]}>
          {(hours) => (
            <button
              type="button"
              class={metadataButtonClass}
              disabled={
                !end() ||
                !isMillis(
                  String(BigInt(end() || '0') - BigInt(hours) * 3600000n),
                )
              }
              onClick={() => preset(hours)}
            >
              {hours === 1 ? '1 hour' : `${hours} hours`}
            </button>
          )}
        </For>
      </div>
      <Show
        when={validHistoryWindow(start(), end())}
        fallback={
          <p role="alert">
            Use exact milliseconds or UTC like 2026-10-06T09:37:00.000Z. Select
            a positive interval up to seven days.
          </p>
        }
      >
        <p>
          {evidenceTime(start())} to {evidenceTime(end())} (exclusive)
        </p>
      </Show>
    </fieldset>
  );
}
