// Paleta y tipografía de Forma (ver forma-pro/src/styles.css): violeta #5b4de0, tinta #1d1d27, Inter.
export default {
  content: ['./index.html', './src/**/*.{js,jsx}'],
  theme: {
    extend: {
      fontFamily: { sans: ['Inter', 'system-ui', '-apple-system', 'Segoe UI', 'sans-serif'], mono: ['JetBrains Mono', 'ui-monospace', 'SF Mono', 'Menlo', 'monospace'] },
      colors: {
        indigo: { 50: '#f2f0fe', 100: '#e8e5fd', 200: '#d9d3fb', 300: '#b9b0f7', 400: '#8a7cf2', 500: '#7466e8', 600: '#5b4de0', 700: '#4a3dc4', 800: '#3b31a0', 900: '#2e2680' },
        slate: { 50: '#f6f6f9', 100: '#efeff3', 200: '#e6e6ec', 300: '#cfcfd8', 400: '#9a9aa8', 500: '#6e6e7d', 600: '#5d5d6d', 700: '#3d3d4d', 800: '#2b2b38', 900: '#1d1d27' },
      },
      boxShadow: { sm: '0 1px 2px rgba(20,20,40,0.06)', lg: '0 1px 2px rgba(20,20,40,0.06), 0 10px 30px -12px rgba(20,20,40,0.22)' },
    },
  },
  plugins: [],
};
