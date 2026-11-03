/** @type {import('tailwindcss').Config} */
export default {
  content: [
    "./app/**/*.{js,ts,jsx,tsx,mdx}",
    "./src/**/*.{js,ts,jsx,tsx}",
  ],
  theme: {
    container: {
      center: true,
      padding: {
        DEFAULT: '1rem',
        sm: '1.5rem',
        lg: '2rem',
      },
      screens: {
        sm: '640px',
        md: '768px',
        lg: '1024px',
        xl: '1280px',
        '2xl': '1320px',
      },
    },
    extend: {
      colors: {
        brand: {
          navy: '#0a1d37',
          'navy-dark': '#071527',
          'navy-light': '#142c4c',
          blue: '#0d6efd',
          'blue-hover': '#0b5ed7',
          'blue-light': '#e7f1ff',
          amber: '#f59e0b',
          'amber-light': '#fef3c7',
        },
      },
      fontFamily: {
        sans: ['var(--font-roboto)', 'ui-sans-serif', 'system-ui', '-apple-system', 'BlinkMacSystemFont', '"Segoe UI"', 'Roboto', '"Helvetica Neue"', 'Arial', '"Noto Sans"', 'sans-serif'],
        desc: ['var(--font-roboto)', 'ui-sans-serif', 'system-ui', 'sans-serif'],
        title: ['var(--font-be-vietnam)', 'ui-sans-serif', 'system-ui', 'sans-serif'],
        display: ['var(--font-be-vietnam)', 'ui-sans-serif', 'system-ui', 'sans-serif'],
        menu: ['var(--font-poppins)', 'ui-sans-serif', 'system-ui', 'sans-serif'],
      },
      boxShadow: {
        'card': '0 4px 20px -2px rgba(10, 29, 55, 0.08)',
        'card-hover': '0 12px 30px -4px rgba(10, 29, 55, 0.16)',
      },
    },
  },
  plugins: [],
}
