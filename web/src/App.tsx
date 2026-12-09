'use client';

import React, { useState, useEffect } from 'react';
import { Header } from './components/layout/Header';
import { Footer } from './components/layout/Footer';
import { HeroSection } from './components/sections/HeroSection';
import { QuickTools } from './components/tools/QuickTools';
import { SolutionsSection } from './components/sections/SolutionsSection';
import { OperationsSection } from './components/sections/OperationsSection';
import { TrustSection } from './components/sections/TrustSection';
import { ContactSection } from './components/sections/ContactSection';
import { HubLookupModal } from './components/tools/HubLookupModal';
import { ServiceDetailPage } from './components/pages/ServiceDetailPage';
import { ConsultationModal } from './components/modals/ConsultationModal';
import { LegalPage } from './components/pages/LegalPage';
import { TrackingView } from './features/tracking/TrackingView';
import { runtimeConfig } from './config/runtime';
import type { ToolTab } from './types';

type AppRoute =
  | { type: 'home' }
  | { type: 'service'; serviceId: string }
  | { type: 'tracking'; trackingNumber: string }
  | { type: 'legal'; document: 'terms' | 'privacy' | 'compensation' };

function parseRoute(pathname: string, hash: string): AppRoute {
  const trackingMatch = pathname.match(/^\/track\/([A-Za-z0-9-]{4,64})\/?$/);
  if (trackingMatch) {
    return { type: 'tracking', trackingNumber: decodeURIComponent(trackingMatch[1]) };
  }
  const serviceMatch = pathname.match(/^\/services\/([a-zA-Z0-9_-]+)\/?$/);
  if (serviceMatch) {
    return { type: 'service', serviceId: serviceMatch[1] };
  }
  const legalPathMatch = pathname.match(/^\/legal\/(terms|privacy|compensation)\/?$/);
  if (legalPathMatch) {
    return { type: 'legal', document: legalPathMatch[1] as 'terms' | 'privacy' | 'compensation' };
  }
  const legalMatch = hash.match(/#\/?legal\/(terms|privacy|compensation)/);
  if (legalMatch) {
    return { type: 'legal', document: legalMatch[1] as 'terms' | 'privacy' | 'compensation' };
  }
  const match = hash.match(/#\/?services\/([a-zA-Z0-9_-]+)/);
  if (match) {
    return { type: 'service', serviceId: match[1] };
  }
  return { type: 'home' };
}

export interface AppProps {
  initialTrackingNumber?: string;
  initialServiceId?: string;
  initialLegalDocument?: 'terms' | 'privacy' | 'compensation';
}

function getInitialRoute(props: AppProps): AppRoute {
  if (props.initialTrackingNumber) {
    return { type: 'tracking', trackingNumber: props.initialTrackingNumber };
  }
  if (props.initialServiceId) {
    return { type: 'service', serviceId: props.initialServiceId };
  }
  if (props.initialLegalDocument) {
    return { type: 'legal', document: props.initialLegalDocument };
  }
  if (typeof window !== 'undefined') {
    return parseRoute(window.location.pathname, window.location.hash);
  }
  return { type: 'home' };
}

function MainApp(props: AppProps) {
  const [currentRoute, setCurrentRoute] = useState<AppRoute>(() => getInitialRoute(props));
  const [isConsultationModalOpen, setIsConsultationModalOpen] = useState(false);
  const [isHubModalOpen, setIsHubModalOpen] = useState(false);
  const [activeToolTab, setActiveToolTab] = useState<ToolTab>('tracking');
  const [initialTrackingCode, setInitialTrackingCode] = useState('');

  // Synchronize hash & path in URL for back/forward browser buttons
  useEffect(() => {
    const syncRoute = () => {
      setCurrentRoute(parseRoute(window.location.pathname, window.location.hash));
    };

    syncRoute();
    window.addEventListener('hashchange', syncRoute);
    window.addEventListener('popstate', syncRoute);
    return () => {
      window.removeEventListener('hashchange', syncRoute);
      window.removeEventListener('popstate', syncRoute);
    };
  }, []);

  const handleOpenPortal = () => {
    if (runtimeConfig.adminPortalUrl) {
      window.location.assign(runtimeConfig.adminPortalUrl);
    }
  };

  const handleSelectToolTab = (tab: ToolTab, code?: string) => {
    setActiveToolTab(tab);
    if (code) {
      setInitialTrackingCode(code);
    }
  };

  const handleNavigateService = (serviceId: string) => {
    setCurrentRoute({ type: 'service', serviceId });
    if (typeof window !== 'undefined') {
      window.history.pushState({}, '', `/services/${serviceId}`);
      window.scrollTo({ top: 0, behavior: 'smooth' });
    }
  };

  const handleNavigateHome = () => {
    setCurrentRoute({ type: 'home' });
    if (typeof window !== 'undefined') {
      window.history.pushState({}, '', '/');
      window.scrollTo({ top: 0, behavior: 'smooth' });
    }
  };

  const currentServiceId = currentRoute.type === 'service' ? currentRoute.serviceId : null;

  // Otherwise render Public Site (Landing Page OR Dedicated Service Page OR Warehouse View)
  return (
    <div className="site-shell">
      <a className="skip-link" href="#main-content">
        Bỏ qua điều hướng
      </a>

      <Header
        onOpenPortal={runtimeConfig.adminPortalUrl ? handleOpenPortal : undefined}
        onOpenConsultation={() => setIsConsultationModalOpen(true)}
        onNavigateService={handleNavigateService}
        onNavigateHome={handleNavigateHome}
        currentServiceId={currentServiceId}
      />

      <main id="main-content">
        {currentRoute.type === 'legal' ? (
          <LegalPage document={currentRoute.document} onBackToHome={handleNavigateHome} />
        ) : currentRoute.type === 'tracking' ? (
          <div className="container" style={{ paddingTop: '48px', paddingBottom: '72px' }}>
            <TrackingView initialCode={currentRoute.trackingNumber} />
          </div>
        ) : currentRoute.type === 'service' ? (
          /* Dedicated Service Page (Express, BBS, Fulfillment, etc.) */
          <ServiceDetailPage
            serviceId={currentRoute.serviceId}
            onBackToHome={handleNavigateHome}
            onNavigateService={handleNavigateService}
            onOpenConsultation={() => setIsConsultationModalOpen(true)}
            onOpenPricingTool={() => {
              handleNavigateHome();
              setTimeout(() => {
                const el = document.getElementById('quick-tools');
                el?.scrollIntoView({ behavior: 'smooth' });
              }, 100);
            }}
          />
        ) : (
          /* Public Landing Page */
          <>
            <HeroSection
              onOpenPortal={runtimeConfig.adminPortalUrl ? handleOpenPortal : undefined}
              onOpenHubLookup={() => setIsHubModalOpen(true)}
              onSelectToolTab={handleSelectToolTab}
            />
            <QuickTools
              activeTab={activeToolTab}
              initialTrackingCode={initialTrackingCode}
              onTabChange={(tab) => setActiveToolTab(tab)}
            />
            <SolutionsSection onSelectService={handleNavigateService} />
            <OperationsSection onOpenPortal={runtimeConfig.adminPortalUrl ? handleOpenPortal : undefined} />
            <TrustSection />
            <ContactSection />
          </>
        )}
      </main>

      <Footer onOpenHubLookup={() => setIsHubModalOpen(true)} />

      {/* Consultation / Business Contact Modal */}
      <ConsultationModal
        isOpen={isConsultationModalOpen}
        onClose={() => setIsConsultationModalOpen(false)}
        defaultService={currentServiceId ? currentServiceId.toUpperCase().replace('-', '_') : undefined}
      />

      {/* Hub Lookup Modal */}
      {isHubModalOpen && (
        <HubLookupModal onClose={() => setIsHubModalOpen(false)} />
      )}
    </div>
  );
}

export default function App(props: AppProps = {}) {
  return <MainApp {...props} />;
}
