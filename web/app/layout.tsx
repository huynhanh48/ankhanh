import type { Metadata } from 'next';
import localFont from 'next/font/local';
import { Poppins, Roboto } from 'next/font/google';
import type { ReactNode } from 'react';
import '../src/assets/css/theme.css';
import '../src/assets/css/phone.css';

const beVietnamPro = localFont({
  src: [
    { path: '../public/fonts/be-vietnam-pro/BeVietnamPro-Regular.ttf', weight: '400', style: 'normal' },
    { path: '../public/fonts/be-vietnam-pro/BeVietnamPro-Medium.ttf', weight: '500', style: 'normal' },
    { path: '../public/fonts/be-vietnam-pro/BeVietnamPro-SemiBold.ttf', weight: '600', style: 'normal' },
    { path: '../public/fonts/be-vietnam-pro/BeVietnamPro-Bold.ttf', weight: '700', style: 'normal' },
    { path: '../public/fonts/be-vietnam-pro/BeVietnamPro-ExtraBold.ttf', weight: '800', style: 'normal' },
    { path: '../public/fonts/be-vietnam-pro/BeVietnamPro-Black.ttf', weight: '900', style: 'normal' },
  ],
  variable: '--font-be-vietnam',
  display: 'swap',
});

const poppins = Poppins({
  subsets: ['latin'],
  weight: ['400', '500', '600', '700', '800'],
  variable: '--font-poppins',
  display: 'swap',
});

const roboto = Roboto({
  subsets: ['latin', 'vietnamese'],
  weight: ['400', '500', '700'],
  variable: '--font-roboto',
  display: 'swap',
});

export const metadata: Metadata = {
  title: 'An Khánh Logistics',
  description: 'Dịch vụ vận tải và logistics An Khánh.',
};

export default function RootLayout({ children }: Readonly<{ children: ReactNode }>) {
  return (
    <html lang="vi">
      <body className={`${beVietnamPro.variable} ${poppins.variable} ${roboto.variable} font-sans`}>
        {children}
      </body>
    </html>
  );
}