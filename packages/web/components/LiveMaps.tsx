"use client";

import { useState } from "react";
import type { PlaceDetails } from "@outrn/contracts";

type Listing = NonNullable<PlaceDetails["liveMaps"]>[number];

export function LiveMaps({ listings }: { listings: Listing[] }) {
  const [selected, setSelected] = useState<Listing>();
  return (
    <section className="detail-panel">
      <h2>Live venue listings</h2>
      <p className="fact-detail">Loads from Apple or Google, which sees your IP address and this place.</p>
      <div style={{ display: "flex", flexWrap: "wrap", gap: 10 }}>
        {listings.map((listing) => (
          <button type="button" key={listing.id} className="primary-button"
            aria-pressed={selected === listing}
            onClick={() => setSelected(selected === listing ? undefined : listing)}>
            {selected === listing ? "Close listing" : listing.label}
          </button>
        ))}
      </div>
      {selected && <iframe key={selected.id} title={selected.label} src={selected.url}
        style={{ width: "100%", height: "70vh", border: 0, marginTop: 12 }} />}
    </section>
  );
}
