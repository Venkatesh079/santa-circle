"use client";

import { useEffect, useState } from "react";
import { Gift } from "lucide-react";
import { event } from "@/lib/event";

export function EventCountdown() {
  const [now, setNow] = useState<number | null>(null);
  useEffect(() => {
    const update = () => setNow(Date.now());
    update();
    const interval = window.setInterval(update, 1000);
    return () => window.clearInterval(interval);
  }, []);

  const target = Date.parse(event.startsAt);
  const seconds = now === null ? null : Math.max(0, Math.ceil((target - now) / 1000));
  // Keep the celebration visible throughout the event's calendar day in India.
  const ended = now !== null && now >= target + 86400000;
  const units = seconds === null ? null : [
    Math.floor(seconds / 86400),
    Math.floor(seconds / 3600) % 24,
    Math.floor(seconds / 60) % 60,
    seconds % 60,
  ];

  return (
    <div className="event-countdown">
      <div className="shell event-countdown-inner">
        <div className="event-countdown-copy">
          <Gift size={20} aria-hidden="true" />
          <span><strong>{ended ? "Thanks for celebrating!" : seconds === 0 ? "It’s Secret Santa day!" : "A little closer to the magic"}</strong><span className="event-countdown-date">Secret Santa · <time dateTime={event.date}>{event.dateLabel}</time></span></span>
        </div>
        {!ended && seconds !== 0 && <div className="event-countdown-clock" role="timer" aria-label="Time until Secret Santa, midnight India time">
          {["Days", "Hours", "Minutes", "Seconds"].map((label, index) => (
            <span className="event-countdown-unit" key={label}>
              <strong>{units ? String(units[index]).padStart(2, "0") : "--"}</strong>
              <span>{label}</span>
            </span>
          ))}
        </div>}
      </div>
    </div>
  );
}
