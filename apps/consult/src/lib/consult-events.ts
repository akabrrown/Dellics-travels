export interface ConsultEventItem {
  id: string;
  title: string;
  format: "In-Person" | "Virtual";
  location: string;
  eventDate: string;
  startTime: string;
  endTime: string;
  startsAt: string;
  endsAt: string;
  description: string;
  totalSeats: number;
  seatsTaken: number;
  seatsLeft: number;
  buttonText: string;
  isPublished: boolean;
}

export function formatEventDate(dateStr: string): string {
  if (!dateStr) return "";
  const dt = new Date(`${dateStr}T12:00:00Z`);
  if (Number.isNaN(dt.getTime())) return dateStr;
  return dt.toLocaleDateString("en-GB", {
    weekday: "long",
    day: "numeric",
    month: "long",
    year: "numeric",
    timeZone: "UTC",
  });
}

export function formatEventTime12h(hhmm: string): string {
  if (!hhmm || !hhmm.includes(":")) return hhmm;
  const [hStr, mStr] = hhmm.split(":");
  const h = Number(hStr);
  if (Number.isNaN(h)) return hhmm;
  const suffix = h >= 12 ? "PM" : "AM";
  const h12 = h % 12 === 0 ? 12 : h % 12;
  return `${h12}:${mStr} ${suffix}`;
}

export function getConsultApiBase(): string {
  return (process.env.NEXT_PUBLIC_API_URL || "http://localhost:3000").replace(/\/+$/, "");
}

export async function fetchPublicEvents(): Promise<ConsultEventItem[]> {
  const res = await fetch(`${getConsultApiBase()}/events`, { cache: "no-store" });
  if (!res.ok) {
    throw new Error(`Failed to fetch events (${res.status})`);
  }
  const json = await res.json();
  return Array.isArray(json?.data) ? json.data : [];
}
