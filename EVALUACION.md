# QA Visual — evaluación y hoja de ruta para que sea un producto de pago

Fecha: 2026-12-02 · Estado evaluado: https://formadigital.cl/validandoqa/

## 1. Qué es hoy
Compara una pantalla de Figma con su captura de desarrollo: diff de píxeles (rayos X, parpadeo, slider) y un reporte de IA (Claude) con hallazgos y CSS sugerido. Hasta 6 pantallas por flujo, exporta PDF. Costo de IA estimado: ~$25 CLP por pantalla (Sonnet 5.5, hipótesis sin medir).

## 2. Lo que impide cobrar hoy (ordenado por gravedad)

| # | Problema | Por qué importa |
|---|---|---|
| 1 | **Nada se guarda.** Las sesiones viven en memoria; al recargar se pierden. «Compartir link» y el Panel de Métricas no funcionan entre visitas (Firestore está desactivado). | Nadie paga por algo que pierde su trabajo. Hoy el botón de compartir promete algo que no cumple. |
| 2 | **El «% Match» no mide calidad.** Compara luminancia píxel a píxel tras escalar al mismo ancho; un desfase de 4 px arriba desplaza todo y baja el score. | Un número engañoso destruye la confianza del equipo en el primer uso. |
| 3 | **La IA estima medidas desde una imagen** («16px vs 14px»). Puede equivocarse con seguridad. | En QA un falso hallazgo cuesta más que no encontrarlo. |
| 4 | **Todo es manual:** exportar de Figma, capturar el sitio, subir ambos. | El tiempo que ahorra se lo come la preparación. |
| 5 | **Los hallazgos terminan en un PDF.** Sin estado (abierto/resuelto), sin asignar, sin enviarlos a Jira/Linear/GitHub, sin re-verificar tras el arreglo. | El valor está en cerrar el ciclo, no en listar defectos. |
| 6 | **Fricción de entrada:** un cuadro bloquea la pantalla pidiendo nombre y correo antes de mostrar valor; mezcla español e inglés («Pixel Diff Map», «Match»). | Se pierde gente antes de verlo funcionar. |
| 7 | **Sin cuentas de equipo, proyectos, historial ni planes.** Acceso de IA solo por lista de correos en Firestore. | No hay a quién venderle ni cómo cobrarle. |
| 8 | **Accesibilidad y rendimiento:** modal sin trampa de foco, slider sin teclado, bundle de 877 kB (incluye Firestore sin uso), análisis en el hilo principal, imágenes recortadas a 800 px de ancho. | Un producto de diseño con fallas de accesibilidad se nota. |
| 9 | **Confianza:** sin política de privacidad ni retención de las imágenes de clientes. | Bancos y agencias preguntan primero por esto (NDA). |

## 3. Hoja de ruta

### Fase 0 — Arreglar lo que rompe la confianza (1–2 semanas)
- Guardar sesiones en la nube por usuario (Firestore de Forma, reglas por dueño) y hacer real el link compartido (solo lectura, con token, revocable).
- Entrar primero al valor: usar el Pixel Diff sin cuenta; pedir Google solo al usar IA.
- Reemplazar el «% Match» por un puntaje que explique de dónde sale (regiones con diferencia, no píxeles), con alineación automática del desfase y umbral ajustable.
- Todo en español, textos cortos, estados vacíos con ejemplo («Prueba con una pantalla de muestra»).
- Quitar Firestore sin uso del cliente, procesar en un Web Worker, subir el límite de 800 px.
- Accesibilidad: foco, teclado en el slider, contraste, roles.

### Fase 1 — Producto mínimo vendible (4–6 semanas)
- **Proyectos y versiones:** varias pantallas por proyecto, historial por pantalla con tendencia («subimos de 78 a 94»).
- **Traer el diseño desde Figma** por URL del frame (Forma ya tiene la app de Figma con OAuth).
- **Capturar el sitio por URL** en varios tamaños (escritorio, tablet, móvil) con un navegador en la nube. Quita el paso manual.
- **Hallazgos accionables:** cajas marcadas sobre la imagen (pedirle a Claude las coordenadas), estado Abierto / En progreso / Resuelto, asignado, comentarios.
- **Re-verificar:** subir la nueva captura y que la herramienta confirme qué hallazgos se cerraron.
- **Máscaras de zonas a ignorar** (datos dinámicos, anuncios, fechas).
- **Salidas:** PDF con marca, enlace público, crear incidencia en Jira / Linear / GitHub con imagen y CSS, aviso a Slack.
- **Planes y cobro** con lo que Forma ya tiene (perfiles Free/Full/Premium, cuotas, Flow en CLP).

### Fase 2 — Lo que justifica pagar más (2–3 meses)
- **Medición exacta, no estimada:** valores reales de Figma (colores, tipografía, espaciados) contra los estilos calculados de la página. Los hallazgos de medidas salen deterministas; la IA queda para lo visual y de contenido. Es el mayor diferencial frente a «una IA mira dos fotos».
- **QA visual en cada pull request** (GitHub Action y extensión de Chrome): comenta el resultado y puede bloquear el merge bajo un puntaje. Genera uso recurrente y venta por equipo.
- **Regresión visual programada** con alertas cuando algo cambia sin avisar.
- **Estados e interacciones:** hover, foco, vacío, error, modo oscuro, todos los tamaños en un solo reporte.
- **Accesibilidad integrada** (WCAG: contraste, tamaño táctil), reutilizando lo que Forma ya mide.
- **Sistema de diseño como fuente de verdad:** usar el del proyecto de Forma para que la IA juzgue contra reglas, no contra una foto.
- **Enterprise:** SSO/SCIM (ya existen en Forma), datos en la nube del cliente, registro de auditoría.

## 4. Quién paga y por qué
- **Equipos con traspaso diseño → desarrollo**: agencias, equipos de producto, bancos y retail con apps móviles.
- **Dolor concreto:** una revisión visual manual toma 30–60 min por pantalla y se repite en cada ciclo; aquí son minutos y quedan registrados.
- **Comprador:** líder de QA, líder de diseño o de frontend. **Usuario:** QA, diseñadores, desarrolladores.

## 5. Modelo de precios (hipótesis a validar, en CLP)
| Plan | Para | Incluye (referencial) |
|---|---|---|
| Free | Probar | 1 proyecto, Pixel Diff ilimitado, 3 análisis de IA al mes |
| Pro (por persona) | Freelance / QA | 200 análisis de IA al mes, historial, exportaciones, enlaces |
| Equipo (por asiento) | Producto / agencias | Proyectos compartidos, Figma y URL, Jira/Linear/Slack, GitHub Action |
| Enterprise | Bancos / retail | SSO, auditoría, datos en su nube, soporte |

Economía de referencia: a ~$25 CLP por análisis, 200 análisis cuestan ~$5.000 CLP de IA. Con un precio Pro de $19.990–$29.990 CLP por persona el margen es alto y deja espacio para la captura por URL, que tiene costo propio. **Son cifras de partida: hay que medir el costo real con una prueba y validar el precio con clientes.**

## 6. Cómo validarlo antes de construir todo
1. Entrevistar a 5–8 personas (2 agencias, 2 equipos de banco/retail, 2 freelancers): cuánto tiempo gastan hoy, qué usan, qué pagarían.
2. Poner la Fase 0 en producción y medir: ¿cuántos suben un par de imágenes?, ¿cuántos vuelven?
3. Ofrecer 3 pilotos de pago a equipos reales con Fase 1 parcial; el precio se prueba con dinero, no con encuestas.
4. Medir el costo real de IA por análisis (hoy es una estimación).

## 7. Qué haría primero
1. Persistencia + link compartido real (Fase 0): sin eso no hay producto.
2. Pixel Diff con alineación y puntaje explicable.
3. Entrar sin cuenta y pedir Google solo para IA.
4. Traer el diseño desde Figma.
5. Hallazgos con estado y envío a Jira/Linear.
