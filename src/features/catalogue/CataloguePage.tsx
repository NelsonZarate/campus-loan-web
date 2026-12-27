import { useAuth0 } from "@auth0/auth0-react";
import { useState } from "react";
import { Clock3, SearchX } from "lucide-react";
import type { Config } from "../../config/environment";
import { useCatalogue } from "./useCatalogue";
import { CatalogueFilters } from "./CatalogueFilters";
import { RefreshControl } from "./RefreshControl";
import { availableCount } from "./AvailabilityBadge";
import { ReservationPanel } from "../loans/ReservationPanel";
import { DeviceCard } from "./DeviceCard";
import { DeviceDetails } from "./DeviceDetails";

export function CataloguePage({
  config,
  student = false,
}: {
  config: Config;
  student?: boolean;
}) {
  const { isAuthenticated } = useAuth0();
  const { items, error, loading, updated, refresh, refreshAfterReservation } =
    useCatalogue(config);
  const [query, setQuery] = useState("");
  const [category, setCategory] = useState("");
  const [selectedId, select] = useState<string>();
  const selected = items?.find((d) => d.modelId === selectedId);
  if (selectedId && !selected) select(undefined);
  const categories = Array.from(
    new Set([category, ...(items ?? []).map((d) => d.category)]),
  )
    .filter(Boolean)
    .sort();
  const term = query.trim().toLowerCase();
  const results = items?.filter(
    (d) =>
      (!category || d.category === category) &&
      [d.brand, d.model, d.category].join(" ").toLowerCase().includes(term),
  );
  return (
    <>
      <section className="hero">
        <div className="showcase" aria-hidden="true">
          <img src="/devices/mbp-14.webp" alt="" className="notebook" />
          <img src="/devices/ipad-air.webp" alt="" className="tablet" />
          <img src="/devices/eos-r6.webp" alt="" className="camera" />
        </div>
        <div className="eyebrow">
          <Clock3 size={16} />
          48-hour loans
        </div>
        <h1>
          Borrow campus tech<span>.</span>
        </h1>
        <p>
          Explore devices for your next project.{" "}
          {isAuthenticated
            ? "Check live availability below."
            : "Sign in to check availability."}
        </p>
      </section>

      <section aria-label="Device catalogue">
        <div className="toolbar">
          <div>
            <h2>
              Device catalogue {items && <small>{results?.length}</small>}
            </h2>
            <RefreshControl {...{ loading, updated, refresh }} />
          </div>
          <CatalogueFilters
            {...{ categories, query, category, setQuery, setCategory }}
          />
        </div>
        {error && (
          <div className="notice" role="alert">
            {error}
            <button className="primary" disabled={loading} onClick={refresh}>
              Retry
            </button>
          </div>
        )}
        {!results ? (
          !error && (
            <div className="grid" role="status" aria-label="Loading devices">
              {[1, 2, 3].map((key) => (
                <div key={key} className="skeleton" aria-hidden="true">
                  <div className="art" />
                </div>
              ))}
            </div>
          )
        ) : results.length === 0 ? (
          <div className="notice" role="status">
            <SearchX />
            {items?.length ? (
              <>
                <span>
                  No devices match your search. Try another model or category.
                </span>
                <button
                  className="primary"
                  onClick={() => {
                    setCategory("");
                    setQuery("");
                  }}
                >
                  Clear filters
                </button>
              </>
            ) : (
              "There are no devices in the catalogue yet."
            )}
          </div>
        ) : (
          <div className="grid">
            {results.map((item) => (
              <DeviceCard
                key={item.modelId}
                item={item}
                select={select}
                stale={!!error}
              />
            ))}
          </div>
        )}
      </section>
      {selected && (
        <DeviceDetails
          device={selected}
          booking={
            isAuthenticated &&
            student && (
              <ReservationPanel
                key={selected.modelId}
                config={config}
                device={selected}
                refresh={refreshAfterReservation}
                available={(availableCount(selected, !!error) ?? 0) > 0}
              />
            )
          }
          stale={!!error}
          close={() => select(undefined)}
          controls={<RefreshControl {...{ loading, updated, refresh }} />}
        />
      )}
    </>
  );
}
