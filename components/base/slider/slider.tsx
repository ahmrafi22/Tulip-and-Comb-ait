"use client";

import type { ReactNode } from "react";
import {
  Label as AriaLabel,
  Slider as AriaSlider,
  SliderThumb as AriaSliderThumb,
  SliderTrack as AriaSliderTrack,
} from "react-aria-components";
import type { SliderProps as AriaSliderProps } from "react-aria-components";
import { cx } from "@/utils/cx";

type SliderValue = number | number[];

type SliderBaseProps<T extends SliderValue> = Omit<
  AriaSliderProps<T>,
  "children" | "className" | "orientation"
> & {
  /** Optional visible label associated with every thumb. */
  label?: ReactNode;
  /** Show the exact value in a persistent bubble above each thumb. Default `true`. */
  showTooltip?: boolean;
  /** Custom visual formatter for the value bubbles. */
  formatValue?: (value: number, index: number) => ReactNode;
  /**
   * A tall track with the knob inside it, as on iOS. The track reaches 18px
   * past each end, so give the slider that much room. Single thumb only.
   */
  thick?: boolean;
  /** With `thick`: a small bar at every multiple of this value. */
  markEvery?: number;
  /** Marks at multiples of this value are taller. */
  markTall?: number;
  className?: string;
};

export type SliderProps = SliderBaseProps<number> & {
  /** Accessible name for the single thumb. */
  thumbLabel?: string;
};

export type RangeSliderProps = SliderBaseProps<number[]> & {
  /** Accessible names for the lower and upper thumbs. */
  thumbLabels?: [string, string];
};

type SliderBaseInternalProps<T extends SliderValue> = SliderBaseProps<T> & {
  thumbLabels: string[];
};

/**
 * Shared single and multi-thumb slider presentation.
 *
 * React Aria owns the value model, drag behavior, hidden range inputs,
 * keyboard controls, RTL handling, and collision rules. BoardUI owns the
 * visual track, selected range, thumbs, and exact-value bubbles.
 */
function SliderBase<T extends SliderValue>({
  className,
  label,
  showTooltip = true,
  formatValue,
  thick = false,
  markEvery,
  markTall,
  thumbLabels,
  ...props
}: SliderBaseInternalProps<T>) {
  return (
    <AriaSlider
      {...props}
      orientation="horizontal"
      className={({ isDisabled }) =>
        cx(
          "group flex w-full min-w-0 flex-col gap-2",
          isDisabled && "cursor-not-allowed opacity-50",
          className,
        )
      }
    >
      {({ state }) => {
        const isRange = state.values.length > 1;
        const startPercent = isRange ? state.getThumbPercent(0) : 0;
        const endPercent = state.getThumbPercent(state.values.length - 1);
        const marks: number[] = [];
        if (thick && markEvery) {
          const last = state.getThumbMaxValue(state.values.length - 1);
          for (let at = Math.ceil(state.getThumbMinValue(0) / markEvery) * markEvery; at <= last; at += markEvery) marks.push(at);
        }

        return (
          <>
            {label != null && (
              <AriaLabel className="text-body-medium text-text-primary">
                {label}
              </AriaLabel>
            )}

            <AriaSliderTrack
              className={cx(
                "relative h-11 w-full touch-none",
                showTooltip && "mt-8",
              )}
            >
              {({ isHovered }) => (
                <>
                  <span
                    aria-hidden
                    className={cx(
                      "absolute top-1/2 -translate-y-1/2 rounded-full",
                      thick
                        ? // The knob is on a dark fill, so the whole track shows the focus.
                          "-start-4.5 -end-4.5 h-9 ring-border-focus-ring ring-offset-2 ring-offset-card group-has-data-focus-visible:ring-2"
                        : "start-0 end-0 h-1.5",
                      "bg-background-tertiary-default shadow-[inset_0_1px_1px_rgb(0_0_0/0.06)]",
                      "transition-colors duration-150 ease",
                      isHovered && "bg-background-tertiary-hover",
                    )}
                  />
                  <span
                    aria-hidden
                    className={cx(
                      "absolute top-1/2 -translate-y-1/2 rounded-full",
                      thick
                        ? "h-9 bg-accent-500"
                        : [
                            "h-1.5 bg-linear-to-r from-accent-500 to-accent-600",
                            "shadow-[inset_0_1px_0_rgb(255_255_255/0.24),0_1px_2px_color-mix(in_srgb,var(--color-accent-600)_16%,transparent)]",
                          ],
                    )}
                    style={{
                      // Thick: the fill wraps around the knob.
                      insetInlineStart: thick ? "-1.125rem" : `${startPercent * 100}%`,
                      insetInlineEnd: thick
                        ? `calc(${(1 - endPercent) * 100}% - 1.125rem)`
                        : `${(1 - endPercent) * 100}%`,
                    }}
                  />

                  {marks.map((at) => {
                    const percent = state.getValuePercent(at);
                    const tall = markTall !== undefined && at % markTall === 0;
                    return (
                      <span
                        key={at}
                        aria-hidden
                        className={cx(
                          "absolute top-1/2 w-0.5 -translate-x-1/2 -translate-y-1/2 rounded-full rtl:translate-x-1/2",
                          "transition-opacity duration-200 ease-out",
                          // Half the track, or two thirds for the tall ones.
                          tall ? "h-6" : "h-4.5",
                          percent <= endPercent
                            ? tall ? "bg-text-white/70" : "bg-text-white/30"
                            : tall ? "bg-text-primary/45" : "bg-text-primary/15",
                          // Clear the way for the knob.
                          Math.abs(at - state.values[0]) < markEvery! * 1.2 && "opacity-0",
                        )}
                        style={{ insetInlineStart: `${percent * 100}%` }}
                      />
                    );
                  })}

                  {state.values.map((value, index) => {
                    const valueLabel =
                      formatValue?.(value, index) ??
                      state.getThumbValueLabel(index);

                    return (
                      <AriaSliderThumb
                        key={index}
                        index={index}
                        aria-label={
                          thumbLabels[index] ??
                          (isRange ? `Value ${index + 1}` : "Value")
                        }
                        className={({
                          isDragging,
                          isHovered: isThumbHovered,
                          isFocusVisible,
                          isDisabled,
                        }) =>
                          cx(
                            "top-1/2 size-7 rounded-full border before:absolute before:-inset-2 before:content-[''] border-border-button-default outline-none",
                            "flex items-center justify-center bg-control-indicator-background",
                            "shadow-[0_2px_4px_rgb(0_0_0/0.10),inset_0_1px_0_rgb(255_255_255/0.8)]",
                            "transition-[scale,box-shadow,border-color] duration-150 ease",
                            isThumbHovered && !isDragging && "scale-105 border-border-button-hover",
                            isDragging && "z-20 scale-110 border-accent-500 shadow-[0_3px_8px_color-mix(in_srgb,var(--color-accent-600)_22%,transparent)]",
                            thick && [
                              "h-8 w-8 scale-100 border-0 shadow-[0_3px_8px_rgb(0_0_0/0.15),0_1px_1px_rgb(0_0_0/0.16)]",
                              "transition-[width] duration-200 ease-out motion-reduce:transition-none",
                              isDragging && "w-9",
                              isFocusVisible && "ring-0 ring-offset-0",
                            ],
                            isFocusVisible && "ring-2 ring-border-focus-ring ring-offset-2",
                            isDisabled ? "cursor-not-allowed" : "cursor-grab active:cursor-grabbing",
                          )
                        }
                      >
                        {({ isDragging, isFocused }) => (
                          <>
                            {showTooltip && (
                              <span
                                aria-hidden
                                className={cx(
                                  "pointer-events-none absolute bottom-[calc(100%+9px)] left-1/2 -translate-x-1/2",
                                  "flex h-7 min-w-8 items-center justify-center rounded-lg border border-border-button-default",
                                  "bg-background-primary-default px-2 text-caption-1-medium whitespace-nowrap text-text-primary shadow-xs",
                                  "transition-[translate,box-shadow] duration-150 ease",
                                  (isDragging || isFocused) && "-translate-y-0.5 shadow-dropdown",
                                )}
                              >
                                {valueLabel}
                                <span
                                  aria-hidden
                                  className="absolute -bottom-[4.5px] left-1/2 size-2 -translate-x-1/2 rotate-45 border-r border-b border-border-button-default bg-background-primary-default"
                                />
                              </span>
                            )}
                            {thick ? null : <span
                              aria-hidden
                              className={cx(
                                "size-2 rounded-full bg-linear-to-b from-accent-500 to-accent-600",
                                "shadow-[inset_0_1px_0_rgb(255_255_255/0.24)] transition-[filter] duration-150 ease",
                                (isDragging || isFocused) && "brightness-110",
                              )}
                            />}
                          </>
                        )}
                      </AriaSliderThumb>
                    );
                  })}
                </>
              )}
            </AriaSliderTrack>
          </>
        );
      }}
    </AriaSlider>
  );
}

/** A single-value slider with an exact-value bubble above the thumb. */
export function Slider({ thumbLabel = "Value", ...props }: SliderProps) {
  return <SliderBase {...props} thumbLabels={[thumbLabel]} />;
}

/** A two-thumb slider for selecting a minimum and maximum value. */
export function RangeSlider({
  thumbLabels = ["Minimum", "Maximum"],
  ...props
}: RangeSliderProps) {
  return <SliderBase {...props} thumbLabels={thumbLabels} />;
}
