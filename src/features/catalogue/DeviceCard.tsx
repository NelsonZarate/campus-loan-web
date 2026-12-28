import { ArrowUpRight } from "lucide-react";
import type { Device } from "../../services/api";
import { AvailabilityBadge } from "./AvailabilityBadge";
export function imageFor(item: Pick<Device, "modelId">) {
  return ["mbp-14", "ipad-air", "eos-r6", "h4n-pro", "usb-c-hub"].includes(
    item.modelId,
  )
    ? "/devices/" + item.modelId + ".webp"
    : "/devices/device.svg";
}
export function DeviceCard({
  item,
  select,
  stale,
}: {
  item: Device;
  select: (id: string) => void;
  stale: boolean;
}) {
  return (
    <article>
      <button className="model" onClick={() => select(item.modelId)}>
        <span className="art">
          <span className="tag">{item.category}</span>
          <img decoding="async" loading="lazy" src={imageFor(item)} alt="" />
        </span>
        <span className="info">
          <span>
            <span className="brand">{item.brand}</span>
            <b>{item.model}</b>
          </span>
          <ArrowUpRight />
        </span>
      </button>
      <AvailabilityBadge item={item} stale={stale} />
    </article>
  );
}
