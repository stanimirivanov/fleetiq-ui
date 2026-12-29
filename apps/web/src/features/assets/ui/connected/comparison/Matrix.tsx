import { createMemo, For, Show } from 'solid-js';
import type { ComparisonQuery } from '../../../model/comparison-query';
import { evidenceTime, evidenceValue } from '../../../model/property-evidence';
import { ReadingActions } from './ReadingActions';
import type { Lane } from './useLane';

export function Matrix(props: { lanes: Lane[]; query: ComparisonQuery }) {
  const times = createMemo(() =>
    [
      ...new Set(
        props.lanes.flatMap(
          (l) => l.page()?.changes.map((c) => c.eventAt) ?? [],
        ),
      ),
    ].sort((a, b) => Number(BigInt(a) - BigInt(b))),
  );
  return (
    <Show when={times().length}>
      <section class="overflow-x-auto" aria-label="Comparison readings">
        <table class="w-full text-left text-sm">
          <caption>Exact event times in UTC</caption>
          <thead>
            <tr>
              <th scope="col">Event</th>
              <For each={props.lanes}>
                {({ ref: [asset, id, v] }) => (
                  <th scope="col">
                    {asset} · {id} v{v}
                  </th>
                )}
              </For>
            </tr>
          </thead>
          <tbody>
            <For each={times()}>
              {(time) => (
                <tr>
                  <th scope="row">{evidenceTime(time)}</th>
                  <For each={props.lanes}>
                    {(lane) => (
                      <Cell lane={lane} time={time} query={props.query} />
                    )}
                  </For>
                </tr>
              )}
            </For>
          </tbody>
        </table>
      </section>
    </Show>
  );
}

function offset(at: string, event: string) {
  const ms = BigInt(at) - BigInt(event);
  if (!ms || ms % 1000n) return `${ms} ms`;
  return ms % 60000n ? `${ms / 1000n} s` : `${ms / 60000n} min`;
}

function Cell(props: { lane: Lane; time: string; query: ComparisonQuery }) {
  const page = props.lane.page;
  const partial = () => {
    const last = page()?.changes.at(-1);
    return (
      page()?.nextAfter && last && BigInt(props.time) >= BigInt(last.eventAt)
    );
  };
  return (
    <td class="p-2">
      <For
        each={page()?.changes.filter((c) => c.eventAt === props.time)}
        fallback={
          !page() ? 'Unavailable' : partial() ? null : 'No returned reading'
        }
      >
        {(item) => (
          <div>
            <strong>
              {evidenceValue(item.value)}
              {item.unit ? ` ${item.unit}` : ''}
            </strong>
            <p>
              {item.quality} · {item.eventTimeBasis}
            </p>
            <p>Received {evidenceTime(item.source.receivedAt)}</p>
            <p class="text-xs text-muted">
              Event age at window end {offset(props.query.end, item.eventAt)} ·
              Receipt offset {offset(item.source.receivedAt, item.eventAt)}
            </p>
            <ReadingActions query={props.query} item={item} />
          </div>
        )}
      </For>
      <Show when={partial()}>
        <p>Possibly incomplete</p>
      </Show>
    </td>
  );
}
