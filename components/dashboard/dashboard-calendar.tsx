
"use client";

import { useMemo, useState } from "react";
import { Calendar as ShadcnCalendar } from "@/components/ui/calendar";
import { Clock3, Leaf } from "lucide-react";

import type { DashboardCalendarEvent } from "@/lib/dashboard/dashboard-data";

function dateKey(value: Date) {
  return [
    value.getFullYear(),
    String(value.getMonth() + 1).padStart(2, "0"),
    String(value.getDate()).padStart(2, "0"),
  ].join("-");
}

export default function DashboardCalendar({
  events,
}: {
  events: DashboardCalendarEvent[];
}) {
  const [selectedDate, setSelectedDate] = useState<Date>(
    () => new Date(),
  );

  const bookingDates = useMemo(
    () =>
      events
        .filter((event) => event.kind === "booking")
        .map((event) => new Date(event.startsAt)),
    [events],
  );

  const deadlineDates = useMemo(
    () =>
      events
        .filter((event) => event.kind === "deadline")
        .map((event) => new Date(event.startsAt)),
    [events],
  );

  const selectedEvents = useMemo(
    () =>
      events
        .filter(
          (event) =>
            dateKey(new Date(event.startsAt)) === dateKey(selectedDate),
        )
        .sort(
          (a, b) =>
            new Date(a.startsAt).getTime() -
            new Date(b.startsAt).getTime(),
        ),
    [events, selectedDate],
  );

  return (
    <article className="flex h-full min-h-0 w-full min-w-0 flex-col overflow-hidden rounded-[23px] border border-[#e6ebdf] bg-white/85 p-4 sm:p-5">

      {/* Header */}
      <div className="mb-2 shrink-0">
        <p className="text-[10px] font-extrabold uppercase tracking-[1.5px] text-[#8b9b88]">
          YOUR SCHEDULE
        </p>

        <h2 className="mt-1 font-[family-name:var(--font-playfair)] text-xl font-semibold text-[#284b34]">
          Calendar
        </h2>
      </div>

      {/* Compact calendar */}
      <div className="shrink-0">
        <ShadcnCalendar
          mode="single"
          selected={selectedDate}
          onSelect={(date) => {
            if (date) setSelectedDate(date);
          }}
          modifiers={{
            booked: bookingDates,
            deadline: deadlineDates,
          }}
          modifiersClassNames={{
            booked:
              "!bg-[#e8f0e6] !text-[#355e3e] font-extrabold ring-1 ring-inset ring-[#b9d1b8]",
            deadline:
              "!bg-[#f5e9dc] !text-[#a66b39] font-extrabold ring-1 ring-inset ring-[#e8c9aa]",
          }}
          className="mx-auto w-full border-0 bg-transparent p-0"
          classNames={{
            months: "flex w-full flex-col",
            month: "flex w-full flex-col gap-2",
            month_caption:
              "relative flex h-8 items-center justify-center",
            caption_label:
              "text-xs font-semibold text-[#284b34]",
            nav: "flex items-center gap-1",
            button_previous:
              "absolute left-1 top-0 inline-flex h-7 w-7 items-center justify-center rounded-md",
            button_next:
              "absolute right-1 top-0 inline-flex h-7 w-7 items-center justify-center rounded-md",
            month_grid: "w-full border-collapse",
            weekdays: "flex w-full",
            weekday:
              "flex-1 text-center text-[10px] font-medium text-[#82917e]",
            week: "mt-1 flex w-full",
            day: "flex-1 p-0 text-center",
            day_button:
              "mx-auto flex h-8 w-8 items-center justify-center rounded-lg text-xs font-medium",
          }}
        />
      </div>

      {/* Legend */}
      <div className="my-2 flex shrink-0 flex-wrap gap-4 border-t border-[#e9eee5] pt-2">
        <span className="flex items-center gap-2 text-[9px] font-semibold text-[#748274]">
          <span className="h-2.5 w-2.5 rounded-full bg-[#426b4c]" />
          Booked
        </span>

        <span className="flex items-center gap-2 text-[9px] font-semibold text-[#748274]">
          <span className="h-2.5 w-2.5 rounded-full bg-[#d58a52]" />
          Deadline
        </span>
      </div>

      {/* Selected date and events */}
      <div className="flex min-h-0 flex-1 flex-col overflow-hidden rounded-[15px] bg-[#f5f7f1] p-3">

        <div className="shrink-0">
          <p className="text-[9px] font-extrabold uppercase tracking-[1.1px] text-[#91a08f]">
            SELECTED DATE
          </p>

          <h3 className="mt-1 text-xs font-bold text-[#35533b]">
            {selectedDate.toLocaleDateString("en-IN", {
              weekday: "long",
              day: "numeric",
              month: "long",
            })}
          </h3>
        </div>

        <div className="mt-2 min-h-0 flex-1 space-y-2 overflow-y-auto pr-1">
          {selectedEvents.length === 0 ? (
            <div className="flex items-center gap-2 py-2">
              <Leaf size={15} className="shrink-0 text-[#8da187]" />

              <p className="text-[10px] leading-5 text-[#899589]">
                Nothing scheduled for this date.
              </p>
            </div>
          ) : (
            selectedEvents.map((event) => (
              <div
                key={event.id}
                className="rounded-xl border border-[#e6ebdf] bg-white p-2.5"
              >
                <div className="flex items-start justify-between gap-2">
                  <p className="min-w-0 text-[10px] font-bold text-[#35533b]">
                    {event.title}
                  </p>

                  <span
                    className={`shrink-0 rounded-full px-2 py-1 text-[8px] font-extrabold ${
                      event.kind === "booking"
                        ? "bg-[#e8f0e6] text-[#426b4c]"
                        : "bg-[#f5e9dc] text-[#a66b39]"
                    }`}
                  >
                    {event.kind === "booking" ? "BOOKED" : "DUE"}
                  </span>
                </div>

                <p className="mt-1.5 flex items-center gap-1.5 text-[9px] text-[#899589]">
                  <Clock3 size={10} />

                  {new Date(event.startsAt).toLocaleTimeString("en-IN", {
                    hour: "numeric",
                    minute: "2-digit",
                  })}
                </p>

                <p className="mt-1 text-[9px] leading-4 text-[#899589]">
                  {event.detail}
                </p>
              </div>
            ))
          )}
        </div>
      </div>
    </article>
  );
}
