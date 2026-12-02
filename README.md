# Visual QA Nexus

Comparación pixel-perfect entre diseño (Figma) y desarrollo, con análisis semántico por IA (Claude).

Publicado en https://formadigital.cl/validandoqa/ (servido desde `forma-pro/public/validandoqa`).

- Pixel Diff y comparación lado a lado: en el navegador, sin cuenta.
- Análisis de IA: inicia sesión con Google; la llamada pasa por la función `qaVisual` de Forma (la clave de Claude vive en el servidor).

```bash
npm install
npm run dev
# build para formadigital.cl:
VITE_BASE=/validandoqa/ npm run build
```
