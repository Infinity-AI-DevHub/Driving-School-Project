'use client';

import { useEffect, useRef, useState } from 'react';
import type { GeoJSONSource, Map as MapView } from 'maplibre-gl';
import { LocalText, useLocale } from '../localization/locale';
import 'maplibre-gl/dist/maplibre-gl.css';

export type Pin = { lat: number; lng: number };
export const isPin = ({ lat, lng }: Pin) => lat >= 5.8 && lat <= 10 && lng >= 79.4 && lng <= 82;

export function LearnerLocationMap({ points, focus, onPick }: { points: Pin[]; focus?: Pin; onPick?: (pin: Pin) => void }) {
  const host = useRef<HTMLDivElement>(null);
  const view = useRef<MapView | null>(null);
  const callback = useRef(onPick);
  const [ready,setReady] = useState(false);
  const [zoomRequired,setZoomRequired] = useState(false);
  const [failed,setFailed] = useState(false);
  const { t } = useLocale();
  useEffect(() => { callback.current = onPick; }, [onPick]);

  useEffect(() => {
    let cancelled = false;
    void import('maplibre-gl').then(({ Map, NavigationControl }) => {
      if (cancelled || !host.current) return;
      const map = new Map({ container:host.current, style:'https://tiles.openfreemap.org/styles/liberty',
        center:[80.6,7.4], zoom:7, maxPitch:0, attributionControl:{ compact:true } });
      view.current = map;
      map.addControl(new NavigationControl({ showCompass:false }));
      map.on('click', ({ lngLat }) => {
        if (!callback.current || !isPin(lngLat)) return;
        if (map.getZoom() < 13) { setZoomRequired(true); return; }
        setZoomRequired(false);
        callback.current({ lat:lngLat.lat, lng:lngLat.lng });
      });
      map.once('load', () => {
        map.addSource('learner-pins', { type:'geojson', data:{ type:'FeatureCollection',features:[] } });
        map.addLayer({ id:'learner-pins',type:'circle',source:'learner-pins',
          paint:{ 'circle-radius':5,'circle-color':'#6639ba','circle-stroke-width':1.5,'circle-stroke-color':'#fff' } });
        setReady(true);
      });
      map.on('error', () => { if (!map.getStyle()?.layers?.length) setFailed(true); });
    }).catch(() => { if (!cancelled) setFailed(true); });
    return () => { cancelled = true; view.current?.remove(); view.current = null; };
  }, []);

  useEffect(() => {
    if (!ready) return;
    (view.current?.getSource('learner-pins') as GeoJSONSource | undefined)?.setData({ type:'FeatureCollection',
      features:points.map(({ lat,lng }) => ({ type:'Feature',geometry:{ type:'Point',coordinates:[lng,lat] },properties:{} })) });
  }, [points,ready]);

  useEffect(() => {
    if (ready && focus) view.current?.jumpTo({ center:[focus.lng,focus.lat], zoom:16 });
  }, [ready,focus]);

  return <>
    <div ref={host} role="region" aria-label={t('Learner location map')}
      style={{ height:'clamp(300px,48vh,540px)', width:'100%', borderRadius:12, overflow:'hidden' }} />
    {onPick && ready && <button type="button" className="dmt-secondary" onClick={() => {
      const center = view.current?.getCenter();
      if (!center || !isPin(center)) return;
      if ((view.current?.getZoom() ?? 0) < 13) { setZoomRequired(true); return; }
      setZoomRequired(false);
      onPick({ lat:center.lat,lng:center.lng });
    }}><LocalText text="Use map centre" /></button>}
    {zoomRequired && <p role="status"><LocalText text="Zoom in to street level before placing the pin." /></p>}
    {failed && <p role="alert"><LocalText text="The location map could not load." /></p>}
  </>;
}
