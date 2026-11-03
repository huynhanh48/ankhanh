import App from '../../../src/App';
import { serviceDetailsData } from '../../../src/data/serviceDetails';
import type { Metadata } from 'next';

interface ServicePageProps {
  params: Promise<{ serviceId: string }>;
}

export function generateStaticParams() {
  return Object.keys(serviceDetailsData).map((serviceId) => ({
    serviceId,
  }));
}

export async function generateMetadata({ params }: ServicePageProps): Promise<Metadata> {
  const { serviceId } = await params;
  const detail = serviceDetailsData[serviceId];
  if (!detail) {
    return { title: 'Dịch vụ - An Khánh Logistics' };
  }
  return {
    title: `${detail.name} | An Khánh Logistics`,
    description: detail.tagline || detail.description,
  };
}

export default async function ServicePage({ params }: ServicePageProps) {
  const { serviceId } = await params;
  return <App initialServiceId={serviceId} />;
}

