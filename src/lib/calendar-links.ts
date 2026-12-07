/**
 * One-tap "add to calendar" links. No sign-in, no keys and no cost: the link opens the person's
 * own Google Calendar or Outlook with the event filled in, and they press Save. Apple Calendar
 * users get the .ics invite attached to the email instead. Safe to use in the browser.
 */

export interface CalendarEventDetails {
  title: string;
  startIso: string;
  endIso: string;
  details?: string;
  location?: string;
}

/** 20261202T170000Z, the form Google's template link takes. */
function googleTime(iso: string): string {
  return new Date(iso).toISOString().replace(/[-:]/g, "").replace(/\.\d{3}/, "");
}

/** 2026-12-02T17:00:00Z, the form Outlook's compose link takes. */
function outlookTime(iso: string): string {
  return new Date(iso).toISOString().replace(/\.\d{3}/, "");
}

export function googleCalendarUrl(event: CalendarEventDetails): string {
  const params = new URLSearchParams({
    action: "TEMPLATE",
    text: event.title,
    dates: `${googleTime(event.startIso)}/${googleTime(event.endIso)}`,
  });
  if (event.details) params.set("details", event.details);
  if (event.location) params.set("location", event.location);
  return `https://calendar.google.com/calendar/render?${params.toString()}`;
}

export function outlookCalendarUrl(event: CalendarEventDetails): string {
  const params = new URLSearchParams({
    path: "/calendar/action/compose",
    rru: "addevent",
    subject: event.title,
    startdt: outlookTime(event.startIso),
    enddt: outlookTime(event.endIso),
  });
  if (event.details) params.set("body", event.details);
  if (event.location) params.set("location", event.location);
  return `https://outlook.live.com/calendar/0/deeplink/compose?${params.toString()}`;
}
