import type { ReactNode } from "react";
import type { Device } from "../../services/api";
import { Dialog } from "../../Dialog";
import { AvailabilityBadge } from "./AvailabilityBadge";
import { imageFor } from "./DeviceCard";
export function DeviceDetails({
  booking,
  controls,
  device,
  close,
  stale,
}: {
  booking: ReactNode;
  controls: ReactNode;
  device: Device;
  close: () => void;
  stale: boolean;
}) {
  return (
    <Dialog close={close}>
      <img className="picture" alt="" src={imageFor(device)} />
      <h2 id="dialog-title">
        {device.brand} {device.model}
      </h2>
      <p>{device.category} · 48-hour loan</p>
      <div aria-live="polite">
        <AvailabilityBadge item={device} stale={stale} />
      </div>
      {booking}
      {controls}
    </Dialog>
  );
}
