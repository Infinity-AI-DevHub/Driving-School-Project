'use client';

import { useLocale } from '../localization/locale';

import { useEffect, useRef, useState } from 'react';
import type { GeoJSONSource, Map as MapView, Marker as MapMarker } from 'maplibre-gl';
import { formatTime, type Fix, type HistoryPin, type Vehicle, type Zone } from './data';
import 'maplibre-gl/dist/maplibre-gl.css';

const noZones: Zone[] = [];
const noHistory: HistoryPin[] = [];
export function TrackingMap({ vehicles = [], route, selected, onSelect, zones = noZones, replayPoint, history = noHistory }: {
  zones?: Zone[]; replayPoint?: Fix; history?: HistoryPin[];
  vehicles?: Pick<Vehicle, 'id' | 'plate' | 'position' | 'stale' | 'deviceStatus' | 'currentIgnition'>[]; route?: Fix[][]; selected?: string; onSelect?: (id: string) => void;
}) {
  const { t: translateInterface } = useLocale();
  const host = useRef<HTMLDivElement>(null);
  const map = useRef<MapView | null>(null);
  const markers = useRef<MapMarker[]>([]);
  const focused = useRef('');
  const locating = useRef(false);
  const select = useRef(onSelect);
  useEffect(() => { select.current = onSelect; }, [onSelect]);
  const [ready,setReady] = useState(false);
  const [error,setError] = useState('');
  const [locationStatus,setLocationStatus] = useState('');

  useEffect(() => {
    let cancelled = false;
    async function mount() {
      try {
        const { Map, NavigationControl, GeolocateControl } = await import('maplibre-gl');
        if (cancelled || !host.current) return;
        const view = new Map({ container: host.current, style: 'https://tiles.openfreemap.org/styles/liberty',
          center: [80.47, 6.15], zoom: 7, maxPitch: 0, attributionControl: { compact: true },
          locale: { 'GeolocateControl.FindMyLocation': 'My location', 'GeolocateControl.LocationNotAvailable': 'Location unavailable. Check browser permissions.' } });
        map.current = view;
        view.addControl(new NavigationControl({ showCompass: false }));
        const location = new GeolocateControl({
          trackUserLocation: true, showUserLocation: true, showAccuracyCircle: true,
          positionOptions: { enableHighAccuracy: true, timeout: 10000, maximumAge: 5000 },
          fitBoundsOptions: { maxZoom: 16 },
        });
        location.on('trackuserlocationstart', () => {
          locating.current = true;
          setLocationStatus('Finding your location…');
        });
        location.on('geolocate', () => setLocationStatus('Your location is shown in blue.'));
        location.on('trackuserlocationend', () => {
          locating.current = false;
          setLocationStatus('');
        });
        location.on('error', (failure) => {
          setLocationStatus(failure.code === 1 ? 'Location permission is blocked. Allow it in your browser to show your position.' :
            'Your location is temporarily unavailable. Try the location control again.');
        });
        view.addControl(location,'top-right');
        view.once('load', () => {
          view.addSource('school-zones', { type:'geojson',data:{ type:'FeatureCollection',features:[] } });
          view.addLayer({ id:'school-zones-fill',type:'fill',source:'school-zones',paint:{ 'fill-color':'#7b45d0','fill-opacity':0.24 } });
          view.addLayer({ id:'school-zones-edge',type:'line',source:'school-zones',paint:{ 'line-color':'#522aa2','line-width':2 } });
          view.addLayer({ id:'school-zones-label',type:'symbol',source:'school-zones',filter:['==',['geometry-type'],'Point'],
            layout:{ 'text-field':['get','name'],'text-size':12,'text-font':['Noto Sans Regular'] },
            paint:{ 'text-color':'#422082','text-halo-color':'#fff','text-halo-width':2 } });
          view.addSource('school-replay', { type:'geojson',data:{ type:'FeatureCollection',features:[] } });
          view.addLayer({ id:'school-replay-point',type:'circle',source:'school-replay',paint:{ 'circle-color':'#f17a10','circle-radius':8,'circle-stroke-width':2,'circle-stroke-color':'#fff' } });
          view.addSource('school-route', { type:'geojson',data:{ type:'FeatureCollection',features:[] } });
          view.addLayer({ id:'school-route-outline',type:'line',source:'school-route',paint:{ 'line-color':'#fff','line-width':8 } });
          view.addLayer({ id:'school-route-line',type:'line',source:'school-route',paint:{ 'line-color':'#6b39cc','line-width':5 },
            layout:{ 'line-join':'round','line-cap':'round' } });
          view.addLayer({ id:'school-route-points',type:'circle',source:'school-route',filter:['==',['geometry-type'],'Point'],
            paint:{ 'circle-color':'#5436a1','circle-radius':6,'circle-stroke-width':2,'circle-stroke-color':'#fff' } });
          view.moveLayer('school-replay-point');
          setReady(true);
        });
        view.on('error', () => { if (!view.isStyleLoaded() && !cancelled) setError('The basemap could not load. Vehicle details remain available below.'); });
      } catch {
        if (!cancelled) setError('This browser could not start the interactive map.');
      }
    }
    void mount();
    return () => { cancelled = true; markers.current.forEach((marker) => marker.remove()); map.current?.remove(); map.current = null; };
  }, []);

  useEffect(() => {
    const view = map.current;
    if (!view || !ready) return;
    let cancelled = false;
    void import('maplibre-gl').then(({ Marker, LngLatBounds }) => {
      if (cancelled) return;
      markers.current.forEach((marker) => marker.remove());
      const plotted = vehicles.filter((item) => item.position);
      markers.current = plotted.map((item) => {
        const point = item.position!;
        const pin = document.createElement('button');
        pin.type = 'button';
        pin.className = 'gps-pin';
        const stale = item.stale || item.deviceStatus !== 'online';
        const ignition = item.currentIgnition;
        pin.dataset.state = ignition == null ? 'unknown' : ignition ? 'on' : 'off';
        pin.dataset.stale = String(Boolean(stale));
        pin.setAttribute('aria-label', point.verified === false ? `${item.plate}, ${translateInterface('Unverified last location')}` :
          `${item.plate}, ${stale ? translateInterface('Stale fix') + ', ' : ''}${translateInterface(ignition == null ? 'Ignition unknown' : ignition ? 'Engine on' : 'Engine off')}`);
        pin.setAttribute('aria-pressed',String(item.id===selected));
        const arrow = document.createElement('span');
        arrow.textContent = point.heading === null ? '●' : '▲';
        arrow.style.transform = `rotate(${point.heading ?? 0}deg)`;
        pin.append(arrow);
        pin.addEventListener('click',() => select.current?.(item.id));
        return new Marker({ element: pin }).setLngLat([point.lng,point.lat]).addTo(view);
      });
      const bounds = new LngLatBounds();
      for (const { point } of history) bounds.extend([point.lng, point.lat]);
      const features = (route ?? []).map((segment) => {
        const coordinates = segment.map(({ lat, lng }) => { bounds.extend([lng,lat]); return [lng,lat]; });
        return { type:'Feature' as const, properties:{}, geometry: coordinates.length === 1
          ? { type:'Point' as const,coordinates:coordinates[0] }
          : { type:'LineString' as const,coordinates } };
      });
      (view.getSource('school-route') as GeoJSONSource | undefined)?.setData({ type:'FeatureCollection',features });
      const active = plotted.find((item) => item.id === selected)?.position;
      if (!route) for (const { position } of plotted) if (position) bounds.extend([position.lng,position.lat]);
      const vehicleKey = selected || plotted.map((item) => item.id).join(',');
      const key = history.length ? JSON.stringify([vehicleKey, history.map(({ point }) => [point.lng, point.lat])]) :
        route ? JSON.stringify(route) : vehicleKey;
      if (key !== focused.current) {
        focused.current = key;
        if (active && !route && !history.length) view.jumpTo({ center:[active.lng,active.lat],zoom:14 });
        else if (!locating.current && !bounds.isEmpty()) view.fitBounds(bounds,{ padding:36,maxZoom:15,duration:0 });
      }
    });
    return () => { cancelled = true; };
  }, [ready,route,selected,vehicles,history,translateInterface]);

  useEffect(() => {
    const view = map.current;
    if (!view || !ready || !history.length) return;
    let cancelled = false;
    const historyMarkers: MapMarker[] = [];
    let activePopup: import('maplibre-gl').Popup | undefined;
    void import('maplibre-gl').then(({ Marker, Popup }) => {
      if (cancelled) return;
      for (const { kind, point, title, detail } of history) {
        const pin = document.createElement('button');
        pin.type = 'button';
        pin.className = 'gps-pin gps-history-pin';
        pin.dataset.kind = kind;
        pin.textContent = kind === 'stop' ? 'P' : '!';
        const timestamp = formatTime(point.at, true);
        pin.setAttribute('aria-label', `${title} · ${timestamp}`);
        const body = document.createElement('div');
        const heading = document.createElement('strong');
        heading.textContent = title;
        body.append(heading, document.createElement('br'), timestamp);
        if (detail) body.append(document.createElement('br'), detail);
        const coordinates: [number, number] = [point.lng, point.lat];
        pin.addEventListener('click', (event) => {
          event.stopPropagation();
          activePopup?.remove();
          activePopup = new Popup({ offset: 18 }).setLngLat(coordinates).setDOMContent(body).addTo(view);
        });
        historyMarkers.push(new Marker({ element: pin }).setLngLat(coordinates).addTo(view));
      }
    });
    return () => { cancelled = true; activePopup?.remove(); historyMarkers.forEach((marker) => marker.remove()); };
  }, [history, ready]);

  useEffect(() => {
    const view = map.current;
    if (!view || !ready) return;
    (view.getSource('school-zones') as GeoJSONSource).setData({ type:'FeatureCollection',
      features: zones.flatMap(({ boundary, name }) => {
        if (!boundary) return [];
        const points = boundary.slice(0,-1);
        const center = points.reduce(([lng,lat],[x,y]) => [lng+x/points.length,lat+y/points.length],[0,0]);
        return [{ type:'Feature' as const, properties:{ name },
          geometry:{ type:'Polygon' as const, coordinates:[boundary] } },
        { type:'Feature' as const, properties:{ name },geometry:{ type:'Point' as const, coordinates:center } }];
      }) });
  }, [ready,zones]);

  useEffect(() => {
    const view = map.current;
    if (!view || !ready) return;
    (view.getSource('school-replay') as GeoJSONSource).setData({ type:'FeatureCollection',
      features: replayPoint ? [{ type:'Feature', properties:{}, geometry:{ type:'Point', coordinates:[replayPoint.lng,replayPoint.lat] } }] : [] });
    if (replayPoint && !locating.current && !view.getBounds().contains([replayPoint.lng,replayPoint.lat])) {
      view.panTo([replayPoint.lng,replayPoint.lat],{ duration:0 });
    }
  }, [ready,replayPoint]);

  return <div className="gps-map-wrap">
    <div ref={host} className="gps-map" data-ready={ready} aria-label={translateInterface("Vehicle location and route map")} />
    {locationStatus && <p role="status" className="gps-location-status">{locationStatus}</p>}
    {error && !ready && <p role="status" className="gps-map-error">{translateInterface(error)}</p>}
  </div>;
}
