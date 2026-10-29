"use client";

import { startTransition, useCallback, useEffect, useRef, useState } from "react";
import {
  addDays,
  addMonths,
  endOfMonth,
  endOfWeek,
  format,
  parseISO,
  startOfMonth,
  startOfWeek,
  subMonths,
} from "date-fns";
import {
  deleteShift,
  deleteShiftsInRange,
  fetchShifts,
  upsertShift,
  upsertShiftsBulk,
} from "@/lib/api";
import { getSupabase } from "@/lib/supabase";
import {
  getShiftExtraAfterHours,
  getShiftExtraBeforeHours,
  getShiftExtraHours,
  type Shift,
  type ShiftType,
} from "@/lib/types";

interface UseShiftsOptions {
  calendarId: string | null;
  currentMonth: Date;
}

function normalizeShift(row: Shift): Shift {
  return {
    ...row,
    extra_hours: getShiftExtraHours(row),
    extra_before_hours: getShiftExtraBeforeHours(row),
    extra_after_hours: getShiftExtraAfterHours(row),
  };
}

function monthRange(month: Date, pad: number) {
  const rangeStart = startOfWeek(startOfMonth(subMonths(month, pad)), {
    weekStartsOn: 0,
  });
  const rangeEnd = endOfWeek(endOfMonth(addMonths(month, pad)), {
    weekStartsOn: 0,
  });
  return { rangeStart, rangeEnd };
}

export function useShifts({ calendarId, currentMonth }: UseShiftsOptions) {
  const [shifts, setShifts] = useState<Shift[]>([]);
  const [booting, setBooting] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const fetchSeq = useRef(0);
  const bootedRef = useRef(false);

  const monthKey = `${currentMonth.getFullYear()}-${currentMonth.getMonth()}`;

  const mergeShifts = useCallback((incoming: Shift[]) => {
    startTransition(() => {
      setShifts((prev) => {
        const map = new Map(prev.map((s) => [s.date, s]));
        for (const row of incoming) {
          map.set(row.date, normalizeShift(row));
        }
        return Array.from(map.values());
      });
    });
  }, []);

  const reload = useCallback(async () => {
    if (!calendarId) {
      setShifts([]);
      setBooting(false);
      return;
    }

    const { rangeStart, rangeEnd } = monthRange(currentMonth, 2);
    const seq = ++fetchSeq.current;

    try {
      const data = await fetchShifts(calendarId, rangeStart, rangeEnd);
      if (seq !== fetchSeq.current) return;
      mergeShifts(data);
      bootedRef.current = true;
      setBooting(false);
      setError(null);
    } catch (e) {
      if (seq !== fetchSeq.current) return;
      setError(
        e instanceof Error ? e.message : "근무 데이터를 불러오지 못했습니다.",
      );
      setBooting(false);
    }
    // currentMonth는 monthKey로 추적
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [calendarId, monthKey, mergeShifts]);

  useEffect(() => {
    void reload();
  }, [reload]);

  useEffect(() => {
    if (!calendarId) return;

    const supabase = getSupabase();
    const channel = supabase
      .channel(`shifts:${calendarId}`)
      .on(
        "postgres_changes",
        {
          event: "*",
          schema: "public",
          table: "shifts",
          filter: `calendar_id=eq.${calendarId}`,
        },
        (payload) => {
          if (payload.eventType === "DELETE") {
            const oldRow = payload.old as { id?: string };
            if (oldRow.id) {
              setShifts((prev) => prev.filter((s) => s.id !== oldRow.id));
            }
            return;
          }

          const raw = payload.new as Shift;
          setShifts((prev) => {
            const idx = prev.findIndex(
              (s) => s.id === raw.id || s.date === raw.date,
            );
            const prevRow = idx >= 0 ? prev[idx]! : null;
            const hasExtraField = Object.prototype.hasOwnProperty.call(
              raw,
              "extra_hours",
            );
            const incomingExtra = getShiftExtraHours(raw);
            const prevExtra = prevRow ? getShiftExtraHours(prevRow) : 0;
            // DB에 extra_hours가 안 남는 경우 realtime이 0으로 덮어쓰지 않게 함
            let nextExtra = prevExtra;
            if (!hasExtraField) nextExtra = prevExtra;
            else if (incomingExtra > 0) nextExtra = incomingExtra;
            else if (prevExtra > 0) nextExtra = prevExtra;
            else nextExtra = 0;

            const keepPlacement = (key: "extra_before_hours" | "extra_after_hours") => {
              const has = Object.prototype.hasOwnProperty.call(raw, key);
              const incoming =
                key === "extra_before_hours"
                  ? getShiftExtraBeforeHours(raw)
                  : getShiftExtraAfterHours(raw);
              const prevVal = prevRow
                ? key === "extra_before_hours"
                  ? getShiftExtraBeforeHours(prevRow)
                  : getShiftExtraAfterHours(prevRow)
                : 0;
              if (!has) return prevVal;
              if (incoming > 0) return incoming;
              if (prevVal > 0 && nextExtra > 0) return prevVal;
              return incoming;
            };

            const row: Shift = {
              ...normalizeShift(raw),
              extra_hours: nextExtra,
              extra_before_hours: keepPlacement("extra_before_hours"),
              extra_after_hours: keepPlacement("extra_after_hours"),
            };
            if (idx >= 0) {
              const next = [...prev];
              next[idx] = row;
              return next;
            }
            return [...prev, row];
          });
        },
      )
      .subscribe();

    return () => {
      void supabase.removeChannel(channel);
    };
  }, [calendarId]);

  const saveShift = useCallback(
    async (input: {
      date: string;
      shiftType: ShiftType;
      note: string;
      updatedBy: string;
      existingId?: string;
      startTime?: string | null;
      endTime?: string | null;
      extraHours?: number | null;
      extraBeforeHours?: number | null;
      extraAfterHours?: number | null;
    }) => {
      if (!calendarId) throw new Error("달력이 없습니다.");
      const requestedExtra =
        Number.isFinite(Number(input.extraHours)) && Number(input.extraHours) > 0
          ? Math.round(Number(input.extraHours) * 10) / 10
          : 0;
      const requestedBefore =
        requestedExtra > 0 &&
        Number.isFinite(Number(input.extraBeforeHours)) &&
        Number(input.extraBeforeHours) > 0
          ? Math.round(Number(input.extraBeforeHours) * 10) / 10
          : 0;
      const requestedAfter =
        requestedExtra > 0 &&
        Number.isFinite(Number(input.extraAfterHours)) &&
        Number(input.extraAfterHours) > 0
          ? Math.round(Number(input.extraAfterHours) * 10) / 10
          : 0;
      const saved = {
        ...normalizeShift(
          await upsertShift({
            calendarId,
            ...input,
          }),
        ),
        // 저장 요청한 추가시간을 항상 반영 (응답 누락 방지)
        extra_hours: requestedExtra,
        extra_before_hours: requestedBefore,
        extra_after_hours: requestedAfter,
      };
      setShifts((prev) => {
        const idx = prev.findIndex(
          (s) => s.id === saved.id || s.date === saved.date,
        );
        if (idx >= 0) {
          const next = [...prev];
          next[idx] = saved;
          return next;
        }
        return [...prev, saved];
      });
      return saved;
    },
    [calendarId],
  );

  const removeShift = useCallback(async (shiftId: string) => {
    await deleteShift(shiftId);
    setShifts((prev) => prev.filter((s) => s.id !== shiftId));
  }, []);

  const removeShiftsInRange = useCallback(
    async (fromDate: string, dayCount: number) => {
      if (!calendarId) throw new Error("달력이 없습니다.");
      const days = Math.max(1, Math.floor(dayCount));
      await deleteShiftsInRange({ calendarId, fromDate, dayCount: days });
      const toDate = format(addDays(parseISO(fromDate), days - 1), "yyyy-MM-dd");
      setShifts((prev) =>
        prev.filter((s) => s.date < fromDate || s.date > toDate),
      );
    },
    [calendarId],
  );

  const saveShiftsBulk = useCallback(
    async (input: {
      updatedBy: string;
      items: {
        date: string;
        shiftType: ShiftType;
        note?: string;
        startTime?: string | null;
        endTime?: string | null;
        extraHours?: number | null;
        extraBeforeHours?: number | null;
        extraAfterHours?: number | null;
      }[];
    }) => {
      if (!calendarId) throw new Error("달력이 없습니다.");
      const saved = await upsertShiftsBulk({
        calendarId,
        updatedBy: input.updatedBy,
        items: input.items,
      });
      setShifts((prev) => {
        const map = new Map(prev.map((s) => [s.date, s]));
        for (const row of saved) {
          map.set(row.date, row);
        }
        return Array.from(map.values());
      });
      return saved;
    },
    [calendarId],
  );

  const shiftByDate = useCallback(
    (dateKey: string) => shifts.find((s) => s.date === dateKey),
    [shifts],
  );

  return {
    shifts,
    loading: booting,
    error,
    reload,
    saveShift,
    saveShiftsBulk,
    removeShift,
    removeShiftsInRange,
    shiftByDate,
  };
}
