// The public website's notice while the portal is closed for maintenance (the website stays open).
import { formatUntil, useMaintenance } from "./maintenanceOptions";

const MaintenanceBar = () => {
  const { status } = useMaintenance();
  if (!status?.on) return null;
  const until = formatUntil(status.until);
  return (
    <div className="maintenance-bar" role="status">
      The school portal is closed for maintenance{until ? ` until ${until}` : ""}. The website is open as usual.
    </div>
  );
};

export default MaintenanceBar;
