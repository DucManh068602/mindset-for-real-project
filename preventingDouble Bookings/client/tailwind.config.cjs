/** @type {import('tailwindcss').Config} */
// .cjs vì client/package.json có "type": "module" — file .js dùng
// module.exports sẽ lỗi/khó đoán với ESM loader của Tailwind/PostCSS.
module.exports = {
  content: ['./index.html', './src/**/*.{js,ts,jsx,tsx}'],
  theme: {
    extend: {
      colors: {
        brand: {
          50: '#f0f9ff',
          100: '#e0f2fe',
          200: '#bae6fd',
          500: '#0ea5e9',
          600: '#0284c7',
          700: '#0369a1',
          900: '#0c4a6e',
        },
        success: { DEFAULT: '#10b981', 500: '#10b981' },
        warning: { DEFAULT: '#f59e0b', 500: '#f59e0b' },
        danger: { DEFAULT: '#ef4444', 500: '#ef4444' },
      },
      fontFamily: {
        sans: ['system-ui', '-apple-system', 'BlinkMacSystemFont', 'Segoe UI', 'Roboto', 'sans-serif'],
      },
    },
  },
  plugins: [],
};
