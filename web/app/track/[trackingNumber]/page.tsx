import App from '../../../src/App';

interface TrackingPageProps {
  params: Promise<{ trackingNumber: string }>;
}

export default async function TrackingPage({ params }: TrackingPageProps) {
  const { trackingNumber } = await params;
  return <App initialTrackingNumber={trackingNumber} />;
}
