"use client";

import { Slider } from "@/components/base/slider/slider";
import { Flow } from "./numbers";

/** "30 min", or whole hours as "2 hr". */
const short = (minutes: number, max: number) => (max > 90 && minutes % 60 === 0 ? `${minutes / 60} hr` : `${minutes} min`);

/** A number of minutes, chosen by sliding. `usual` is shown as a reminder. */
export function MinutesSlider({
  label, value, limits: [min, max], usual, onChange,
}: {
  label: string;
  value: number;
  limits: readonly [number, number];
  usual?: number;
  onChange: (minutes: number) => void;
}) {
  const tall = max > 90 ? 60 : 30;
  const labels = Array.from({ length: Math.floor(max / tall) }, (_, i) => (i + 1) * tall);
  return (
    <div>
      <div className="flex flex-wrap items-baseline gap-x-2">
        <span className="text-body-medium">{label}</span>
        {usual ? <span className="text-body-regular text-text-secondary">Usually {usual} min</span> : null}
        <Flow value={value} suffix=" min" className="ms-auto text-headline-semibold tabular-nums" />
      </div>
      <div className="mt-1 px-4.5">
        <Slider thick markEvery={10} markTall={tall} thumbLabel={label} showTooltip={false} value={value} minValue={min} maxValue={max} step={5} onChange={onChange} />
        <div aria-hidden className="relative h-4 text-caption-1-medium whitespace-nowrap text-text-secondary tabular-nums">
          <span className="absolute -start-4.5">{min} min</span>
          {labels.map((at) => (
            at === max ? (
              <span key={at} className="absolute -end-4.5">{short(at, max)}</span>
            ) : (
              <span key={at} className="absolute -translate-x-1/2 rtl:translate-x-1/2" style={{ insetInlineStart: `${((at - min) / (max - min)) * 100}%` }}>
                {short(at, max)}
              </span>
            )
          ))}
        </div>
      </div>
    </div>
  );
}
