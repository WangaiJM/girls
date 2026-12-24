// Maintenance mode (see backend modules/maintenance): when the super admin closes the portal,
// everyone else sees the maintenance page in the portal and on the login page, and the public
// website shows a small notice. Pages ask the server every minute, and at once when a request
// is refused with { maintenance: true } (api/client.ts sends MAINTENANCE_EVENT).
import { useEffect, useState } from "react";
import { api } from "../../api/client";

export type MaintenanceStatus = {
  on: boolean;
  message: string;
  until: string | null; // "2027-01-04T18:00", Kenyan time
  changedAt: string | null;
};

export const MAINTENANCE_EVENT = "portal-maintenance";

export function useMaintenance() {
  const [status, setStatus] = useState<MaintenanceStatus | null>(null);

  useEffect(() => {
    let alive = true;
    const check = () =>
      api<MaintenanceStatus>("/maintenance")
        .then((data) => alive && setStatus(data))
        .catch(() => undefined); // server unreachable: carry on as before
    check();
    const timer = window.setInterval(check, 60_000);
    window.addEventListener(MAINTENANCE_EVENT, check);
    return () => {
      alive = false;
      window.clearInterval(timer);
      window.removeEventListener(MAINTENANCE_EVENT, check);
    };
  }, []);

  return { status, setStatus };
}

// "Mon 4 Jan, 6:00 pm" (the time is Kenyan time, whatever the viewer's computer is set to).
export function formatUntil(until: string | null) {
  if (!until) return "";
  const date = new Date(`${until}:00+03:00`);
  if (Number.isNaN(date.getTime())) return until;
  return date.toLocaleString("en-KE", {
    timeZone: "Africa/Nairobi",
    weekday: "short",
    day: "numeric",
    month: "short",
    hour: "numeric",
    minute: "2-digit",
  });
}
