"use client";

import { CriticalPoint } from "@nro-weather/shared";
import Map, { Marker, NavigationControl } from "react-map-gl/maplibre";
import { openStreetMapRasterStyle } from "../../lib/map-style";

const initialViewState = {
  latitude: -13.8,
  longitude: -55.7,
  zoom: 5.8
};
const mapStyle = openStreetMapRasterStyle;

export function CriticalPointsMap({ points }: { points: CriticalPoint[] }) {
  return (
    <div className="h-64 overflow-hidden rounded-2xl border border-white/70 shadow-card">
      <Map initialViewState={initialViewState} mapStyle={mapStyle}>
        <div className="absolute left-3 top-3 z-10 rounded-md bg-white/90 px-2 py-1 text-xs font-medium text-nro-blue shadow">
          Mapa aberto (OSM)
        </div>
        <NavigationControl position="top-right" />
        {points.map((point) => (
          <Marker key={point.pointId} longitude={point.lon} latitude={point.lat} anchor="bottom">
            <div className="h-3 w-3 rounded-full bg-red-500 ring-2 ring-white" title={point.pointName} />
          </Marker>
        ))}
      </Map>
    </div>
  );
}
