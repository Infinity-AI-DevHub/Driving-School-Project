import Image from 'next/image';
import { CarFront } from 'lucide-react';
import { LocalText } from '../localization/locale';
import './portal-preloader.css';

export function PortalPreloader() {
  return <div className="portal-preloader" role="status" aria-live="polite" aria-label="Loading Ruwansiri Driving School">
    <div className="portal-preloader-brand">
      <span className="portal-preloader-icon"><CarFront size={25} strokeWidth={1.9} aria-hidden="true" /></span>
      <span><strong>Ruwansiri</strong><small><LocalText text="Driving School" /></small></span>
    </div>
    <div className="portal-preloader-content">
      <div className="portal-preloader-scene" aria-hidden="true">
        <div className="portal-preloader-halo" />
        <div className="portal-preloader-orbit portal-preloader-orbit-outer" />
        <div className="portal-preloader-orbit portal-preloader-orbit-inner" />
        <div className="portal-preloader-road">
          <div className="portal-preloader-lanes" />
        </div>
        <div className="portal-preloader-shadow" />
        <Image className="portal-preloader-car" src="/learner-car.webp" alt="" width={900} height={467} sizes="(max-width: 600px) 270px, 370px" loading="eager" fetchPriority="high" />
      </div>
      <p className="portal-preloader-label"><LocalText text="Getting your portal ready…" /></p>
      <div className="portal-preloader-track" aria-hidden="true"><span /></div>
    </div>
  </div>;
}
