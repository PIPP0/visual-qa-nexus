# Visual QA Nexus

Comparación pixel-perfect entre diseño (Figma) y desarrollo, con análisis semántico por IA (Gemini).

## Uso
```bash
npm install
cp .env.example .env   # completa VITE_GEMINI_API_KEY (y opcionalmente VITE_FIREBASE_CONFIG)
npm run dev
```

Sin clave de Gemini el Pixel Diff funciona igual; solo falta el análisis de IA.
Sin Firebase las sesiones quedan solo en memoria (no hay link compartido persistente).

> Las variables `VITE_*` quedan visibles en el navegador. Restringe la clave de Gemini por dominio (HTTP referrer).
