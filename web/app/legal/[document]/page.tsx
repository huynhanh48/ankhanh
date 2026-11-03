import App from '../../../src/App';
import type { Metadata } from 'next';

interface LegalPageProps {
  params: Promise<{ document: string }>;
}

export function generateStaticParams() {
  return [
    { document: 'terms' },
    { document: 'privacy' },
    { document: 'compensation' },
  ];
}

const titles: Record<string, string> = {
  terms: 'Điều khoản dịch vụ | An Khánh Logistics',
  privacy: 'Chính sách bảo mật | An Khánh Logistics',
  compensation: 'Chính sách bồi thường khiếu nại | An Khánh Logistics',
};

export async function generateMetadata({ params }: LegalPageProps): Promise<Metadata> {
  const { document } = await params;
  return {
    title: titles[document] || 'Văn bản pháp lý | An Khánh Logistics',
  };
}

export default async function LegalDocPage({ params }: LegalPageProps) {
  const { document } = await params;
  return <App initialLegalDocument={document as 'terms' | 'privacy' | 'compensation'} />;
}

