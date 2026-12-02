import React, { useState, useEffect, useRef } from 'react';
import {
  Upload, FileImage, FileVideo, Play, CheckCircle2, AlertCircle, Search, FileText, Download, Share2,
  Layers, SplitSquareHorizontal, Check, RefreshCw, X, Type, LayoutTemplate, Palette, MessageSquare,
  Activity, BarChart3, List, Calendar, PlusCircle, User, Users, LogOut, Trash2, Plus, ChevronDown, Ruler, MinusCircle, SpellCheck, Maximize2, AlignLeft, ClipboardCopy
} from 'lucide-react';
import DOMPurify from 'dompurify';
import { initializeApp } from 'firebase/app';
import { getAuth, GoogleAuthProvider, signInWithPopup, signInWithRedirect, getRedirectResult, signOut, onAuthStateChanged } from 'firebase/auth';

// --- Firebase (proyecto de Forma): solo para iniciar sesión con Google. La clave de Claude vive en el servidor. ---
const enFormaDigital = typeof location !== 'undefined' && ['formadigital.cl', 'www.formadigital.cl'].includes(location.hostname);
const firebaseConfig = {
  apiKey: 'AIzaSyCkNCe0hVw6ffVmpT5b2KeBEbxXQdYQQW8',
  authDomain: enFormaDigital ? location.hostname : 'forma-pro-cl26.firebaseapp.com',
  projectId: 'forma-pro-cl26',
  storageBucket: 'forma-pro-cl26.firebasestorage.app',
  messagingSenderId: '515605801786',
  appId: '1:515605801786:web:e289ead5064d9eaab2be03'
};
const app = initializeApp(firebaseConfig);
const auth = getAuth(app);
const FUNCIONES = 'https://southamerica-west1-forma-pro-cl26.cloudfunctions.net';

// --- Helper Functions ---
const fileToBase64 = (file) => new Promise((resolve, reject) => {
  const reader = new FileReader();
  reader.readAsDataURL(file);
  reader.onload = () => resolve(reader.result);
  reader.onerror = (error) => reject(error);
});

const compressImage = async (base64Str, maxWidth = 800, quality = 0.72) => {
  return new Promise((resolve) => {
    const img = new Image();
    img.src = base64Str;
    img.onload = () => {
      const canvas = document.createElement('canvas');
      let width = img.width;
      let height = img.height;
      if (width > maxWidth) {
        height = Math.round((height * maxWidth) / width);
        width = maxWidth;
      }
      canvas.width = width;
      canvas.height = height;
      const ctx = canvas.getContext('2d');
      ctx.drawImage(img, 0, 0, width, height);
      resolve(canvas.toDataURL('image/jpeg', quality));
    };
  });
};

const extractFrameFromVideo = (file) => new Promise((resolve) => {
  const url = URL.createObjectURL(file);
  const video = document.createElement('video');
  video.src = url;
  video.muted = true;
  video.play();
  video.onloadeddata = () => {
    video.currentTime = Math.min(1, video.duration / 2);
  };
  video.onseeked = () => {
    const canvas = document.createElement('canvas');
    canvas.width = video.videoWidth;
    canvas.height = video.videoHeight;
    const ctx = canvas.getContext('2d');
    ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
    URL.revokeObjectURL(url);
    resolve(canvas.toDataURL('image/jpeg', 0.8));
  };
});

const loadImage = (src) => new Promise((resolve) => {
  const img = new Image();
  img.crossOrigin = 'Anonymous';
  img.onload = () => resolve(img);
  img.src = src;
});

/** Correcciones de ilustración para las pantallas de ejemplo (coinciden con cómo se dibujan en cargarEjemplo). No usa IA. */
const ejemploHallazgos = () => ({
  report: '',
  observationMsg: 'Ejemplo ilustrativo: así se ven las correcciones con tus propias pantallas.',
  findings: [
    { category: 'texto', severity: 'alta', element: 'Movimiento "Farmacia"', location: 'tercera fila de la lista', region: { x: 23, y: 66, w: 19, h: 4 }, title: 'Fecha distinta al diseño', expected: '"Ayer 19:20"', actual: '"Hoy 09:15"', diffPx: '—', explanation: 'El texto de la fecha no coincide con el diseño. Revisa el formato y la fuente de datos.', fix: 'Mostrar "Ayer 19:20" (formato: Hoy/Ayer + hora HH:mm).' },
    { category: 'color', severity: 'alta', element: 'Ícono de "Transferencia"', location: 'segunda fila de la lista', region: { x: 9, y: 48, w: 10, h: 5 }, title: 'Color del ícono incorrecto', expected: '#5b4de0 (violeta)', actual: '≈ #c2312f (rojo)', diffPx: '—', explanation: 'El círculo de la segunda fila usa el color de error en vez del violeta de marca.', fix: 'background: #5b4de0;' },
    { category: 'tamano', severity: 'media', element: 'Botón "Ver todos los movimientos"', location: 'parte inferior', region: { x: 5.5, y: 81, w: 89, h: 8.5 }, title: 'Botón más bajo y con esquinas casi rectas', expected: 'Alto 52 px, radio 12 px', actual: 'Alto ≈ 44 px, radio ≈ 4 px', diffPx: '−8 px de alto; −8 px de radio', explanation: 'El botón se ve más pequeño y menos redondeado que en el diseño.', fix: 'height: 52px;\nborder-radius: 12px;' },
    { category: 'tipografia', severity: 'media', element: 'Título "Hola, Camila"', location: 'bajo la barra superior', region: { x: 5.5, y: 14.5, w: 45, h: 5 }, title: 'Tamaño de fuente menor', expected: 'Inter 26 px, peso 700', actual: 'Inter ≈ 22 px, peso 700', diffPx: '−4 px de tamaño', explanation: 'El título se ve más pequeño que en el diseño.', fix: 'font-size: 26px;' },
    { category: 'espaciado', severity: 'media', element: 'Subtítulo "Estos son tus movimientos de hoy"', location: 'bajo el título', region: { x: 5.5, y: 21, w: 70, h: 3.2 }, title: 'Separación excesiva bajo el título', expected: 'Subtítulo a 30 px bajo la línea del título', actual: 'Subtítulo ≈ 32 px bajo la línea del título, y el bloque completo ≈ 6–8 px más abajo', diffPx: '+8 px hacia abajo', explanation: 'Todo el bloque de saludo está desplazado hacia abajo respecto del diseño.', fix: 'margin-top: 0; /* quitar ≈ 8px */' },
    { category: 'color', severity: 'baja', element: 'Botón "Ver todos los movimientos"', location: 'parte inferior', region: { x: 5.5, y: 81, w: 89, h: 8.5 }, title: 'Violeta del botón más claro', expected: '#5b4de0', actual: '≈ #7466e8', diffPx: '—', explanation: 'El fondo del botón es un tono más claro que el del diseño.', fix: 'background: #5b4de0;' }
  ],
  annotations: [
    { y_percent: 82, text: 'Alto y radio del botón' },
    { y_percent: 20, text: 'Título y espaciado' },
    { y_percent: 40, text: 'Color del ícono' },
    { y_percent: 58, text: 'Fecha distinta' }
  ]
});

// Tipos de corrección para desarrollo (los antiguos —layout, typography, content, assets— se siguen leyendo)
const CATEGORIAS = {
  espaciado: { label: 'Espaciado', Icon: Ruler, card: 'bg-violet-50 border-violet-200', icon: 'text-violet-600' },
  elemento_faltante: { label: 'Falta un elemento', Icon: MinusCircle, card: 'bg-red-50 border-red-200', icon: 'text-red-600' },
  elemento_sobrante: { label: 'Sobra un elemento', Icon: PlusCircle, card: 'bg-orange-50 border-orange-200', icon: 'text-orange-600' },
  texto: { label: 'Texto y ortografía', Icon: SpellCheck, card: 'bg-amber-50 border-amber-200', icon: 'text-amber-600' },
  tipografia: { label: 'Tipografía', Icon: Type, card: 'bg-blue-50 border-blue-200', icon: 'text-blue-600' },
  color: { label: 'Color', Icon: Palette, card: 'bg-pink-50 border-pink-200', icon: 'text-pink-600' },
  tamano: { label: 'Tamaño', Icon: Maximize2, card: 'bg-teal-50 border-teal-200', icon: 'text-teal-600' },
  alineacion: { label: 'Alineación', Icon: AlignLeft, card: 'bg-purple-50 border-purple-200', icon: 'text-purple-600' },
  imagen_icono: { label: 'Imagen o ícono', Icon: FileImage, card: 'bg-emerald-50 border-emerald-200', icon: 'text-emerald-600' },
  layout: { label: 'Layout', Icon: LayoutTemplate, card: 'bg-purple-50 border-purple-200', icon: 'text-purple-600' },
  typography: { label: 'Tipografía', Icon: Type, card: 'bg-blue-50 border-blue-200', icon: 'text-blue-600' },
  content: { label: 'Contenido', Icon: MessageSquare, card: 'bg-orange-50 border-orange-200', icon: 'text-orange-600' },
  assets: { label: 'Imagen o ícono', Icon: FileImage, card: 'bg-emerald-50 border-emerald-200', icon: 'text-emerald-600' },
  otro: { label: 'Otro', Icon: AlertCircle, card: 'bg-slate-50 border-slate-200', icon: 'text-slate-500' }
};
const metaCategoria = (c) => CATEGORIAS[String(c || '').toLowerCase()] || CATEGORIAS.otro;
const SEVERIDADES = {
  alta: { label: 'Alta', cls: 'bg-red-100 text-red-700 border-red-200', orden: 0 },
  media: { label: 'Media', cls: 'bg-amber-100 text-amber-800 border-amber-200', orden: 1 },
  baja: { label: 'Baja', cls: 'bg-slate-100 text-slate-600 border-slate-200', orden: 2 }
};
const severidadDe = (f) => (SEVERIDADES[f?.severity] ? f.severity : 'media');
const ordenarHallazgos = (lista) => [...(lista || [])].sort((a, b) => SEVERIDADES[severidadDe(a)].orden - SEVERIDADES[severidadDe(b)].orden);

/** Texto listo para pegar en un ticket (Jira, Linear, GitHub). */
const ticketDe = (f, pantalla) => [
  `[${SEVERIDADES[severidadDe(f)].label}] ${f.title}${pantalla ? ` — ${pantalla}` : ''}`,
  f.element ? `Elemento: ${f.element}${f.location ? ` (${f.location})` : ''}` : '',
  `Tipo: ${metaCategoria(f.category).label}`,
  f.expected ? `Esperado (Figma): ${f.expected}` : '',
  f.actual ? `Actual (desarrollo): ${f.actual}` : '',
  f.diffPx && f.diffPx !== '—' ? `Diferencia: ${f.diffPx}` : '',
  f.fix ? `Corrección:\n${f.fix}` : ''
].filter(Boolean).join('\n');

/** Ancho por defecto: pantalla de celular estándar (iPhone actual), en px CSS. */
const ANCHO_CELULAR = 390;

const MAX_SCREENS = 6;

const createEmptyScreen = (index) => ({
  id: Math.random().toString(36).substring(2, 9),
  name: `Pantalla ${index}`,
  designSrc: null,
  devSrc: null,
  designFileName: '',
  devFileName: '',
  designAnchoOriginal: null,
  esEjemplo: false,
  designLoading: false,
  designProgress: 0,
  devLoading: false,
  devProgress: 0,
  isAnalyzing: false,
  analyzeProgress: 0,
  designProcessedSrc: null,
  devProcessedSrc: null,
  diffSrc: null,
  matchScore: 0,
  aiReport: '',
  aiFindings: [],
  diffBox: null,
  observationMsg: '',
  annotations: [],
  analyzed: false
});

// --- Main Application Component ---
export default function QAVisualizerApp() {
  const [user, setUser] = useState(null);
  const currentProfile = user ? { name: user.displayName || user.email, email: String(user.email || '').toLowerCase() } : null;

  // --- Ingreso: nada bloquea la pantalla; se pide Google solo para IA, guardar y compartir ---
  const [mostrarIngreso, setMostrarIngreso] = useState(false);
  const [motivoIngreso, setMotivoIngreso] = useState('');
  const [loginError, setLoginError] = useState('');
  const [showUserMenu, setShowUserMenu] = useState(false);

  // --- Estados de Flujo / Múltiples Pantallas ---
  const [flowName, setFlowName] = useState('');
  const [screens, setScreens] = useState([createEmptyScreen(1)]);
  const [activeScreenIndex, setActiveScreenIndex] = useState(0);
  const [draggingTarget, setDraggingTarget] = useState(null); // { screenId, type }
  const [batchProgress, setBatchProgress] = useState(null); // { current, total, screenName }

  // Estados de interacción visual (Slider, Diff, Anotaciones)
  const [sliderPos, setSliderPos] = useState(50);
  const [isDraggingSlider, setIsDraggingSlider] = useState(false);
  const sliderRef = useRef(null);
  const resultsRef = useRef(null);
  const [diffViewMode, setDiffViewMode] = useState('xray'); // 'xray' | 'blink'
  const [showAnnotations, setShowAnnotations] = useState(false);
  const [isProcessing, setIsProcessing] = useState(false);
  const [statusText, setStatusText] = useState('');
  const [activeTab, setActiveTab] = useState('report'); // report, diff, slider
  const [sessionId, setSessionId] = useState('');
  const [shareMessage, setShareMessage] = useState('');
  const [mostrarAjusteAncho, setMostrarAjusteAncho] = useState(false);
  const [anchoCss, setAnchoCss] = useState(String(ANCHO_CELULAR)); // ancho real del diseño en px CSS, para medir en px
  const [filtroCategoria, setFiltroCategoria] = useState('todas');
  const [hallazgoActivo, setHallazgoActivo] = useState(null);
  const [tolerancia, setTolerancia] = useState(30); // sensibilidad del diff: menor = más estricto

  // Guardado en la nube y vista compartida
  const [guardado, setGuardado] = useState(''); // '' | 'guardando' | 'ok' | 'error'
  const [soloLectura, setSoloLectura] = useState(false);
  const [autorCompartido, setAutorCompartido] = useState('');
  const [errorCompartido, setErrorCompartido] = useState('');

  // Mis análisis
  const [appView, setAppView] = useState('main'); // 'main' | 'dashboard'
  const [misSesiones, setMisSesiones] = useState([]);
  const [dashLoading, setDashLoading] = useState(false);
  const [dashError, setDashError] = useState('');

  const showToast = (msg) => {
    setShareMessage(msg);
    setTimeout(() => setShareMessage(''), 4500);
  };

  const pedirIngreso = (motivo) => {
    setMotivoIngreso(motivo);
    setLoginError('');
    setMostrarIngreso(true);
  };

  /** Habla con la función qaVisual de Forma. Las acciones de la cuenta llevan el token de Google. */
  const llamarServidor = async (cuerpo, conSesion = true) => {
    const headers = { 'Content-Type': 'application/json' };
    if (conSesion) {
      if (!user) throw new Error('Inicia sesión con Google.');
      headers['X-Forma-Token'] = await user.getIdToken();
    }
    const r = await fetch(`${FUNCIONES}/qaVisual`, { method: 'POST', headers, body: JSON.stringify(cuerpo) });
    const data = await r.json().catch(() => ({}));
    if (!r.ok) throw new Error(data.error || 'No pudimos completar la petición.');
    return data;
  };

  // Una imagen guardada no puede pesar más de ~450 KB en base64: se reduce lo necesario.
  const ajustarPeso = async (src) => {
    let actual = src;
    for (let i = 0; i < 6 && actual.length > 440000; i++) {
      const img = await loadImage(actual);
      const c = document.createElement('canvas');
      c.width = Math.round(img.width * 0.85);
      c.height = Math.round(img.height * 0.85);
      c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
      actual = c.toDataURL('image/jpeg', 0.7);
    }
    return actual;
  };

  /** Guarda el análisis en la cuenta de quien entró. Devuelve el id guardado. */
  const guardarSesion = async (pantallas, nombre, idActual) => {
    setGuardado('guardando');
    try {
      const payload = [];
      for (const p of pantallas) {
        payload.push({
          name: p.name, matchScore: p.matchScore, aiReport: p.aiReport, aiFindings: p.aiFindings,
          observationMsg: p.observationMsg, annotations: p.annotations, alineacion: p.alineacion || null,
          designSrc: await ajustarPeso(p.designProcessedSrc || p.designSrc),
          devSrc: await ajustarPeso(p.devProcessedSrc || p.devSrc)
        });
      }
      const data = await llamarServidor({ accion: 'guardar', id: idActual || undefined, nombre, autorNombre: currentProfile?.name || '', pantallas: payload });
      setGuardado('ok');
      return data.id;
    } catch (e) {
      console.warn('No se pudo guardar:', e);
      setGuardado('error');
      return null;
    }
  };

  /** Arma las pantallas de una sesión guardada y vuelve a calcular el mapa de diferencias en este equipo. */
  const hidratarSesion = async (ses) => {
    const base = (ses.pantallas || []).map((p, i) => ({
      ...createEmptyScreen(i + 1),
      name: p.name, matchScore: p.matchScore, aiReport: p.aiReport || '', aiFindings: p.aiFindings || [],
      observationMsg: p.observationMsg || '', annotations: p.annotations || [], alineacion: p.alineacion || null,
      designSrc: p.designSrc, devSrc: p.devSrc, designProcessedSrc: p.designSrc, devProcessedSrc: p.devSrc, analyzed: true
    }));
    const completas = await Promise.all(base.map(async (sc) => {
      const d = await performPixelDiff(sc.designProcessedSrc, sc.devProcessedSrc, { tolerancia: 30, alineacion: sc.alineacion || { dx: 0, dy: 0 } });
      return { ...sc, diffSrc: d.diffDataUrl, diffBox: d.diffBox, zonas: d.zonas };
    }));
    setFlowName(ses.nombre || '');
    setScreens(completas);
    setActiveScreenIndex(0);
    setSessionId(ses.id);
    setGuardado('ok');
    setActiveTab('report');
  };

  // Sesión de Google (compartida con Forma si ya entraste ahí)
  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, (u) => {
      const real = u && !u.isAnonymous ? u : null;
      setUser(real);
      if (real) setMostrarIngreso(false);
    });
    return () => unsubscribe();
  }, []);

  // Al volver de Google (redirección en la misma pestaña, como en Forma) se completa el ingreso.
  useEffect(() => {
    getRedirectResult(auth).catch((err) => {
      console.error('Ingreso con Google:', err);
      setLoginError('No pudimos completar el ingreso con Google. Intenta de nuevo.');
      setMostrarIngreso(true);
    });
  }, []);

  const loginConGoogle = async () => {
    const provider = new GoogleAuthProvider();
    provider.setCustomParameters({ prompt: 'select_account' });
    try {
      // En formadigital.cl: a Google y de vuelta en esta pestaña. En otros lugares, ventana de Google.
      if (enFormaDigital) await signInWithRedirect(auth, provider);
      else await signInWithPopup(auth, provider);
    } catch (err) {
      if (err?.code !== 'auth/popup-closed-by-user') setLoginError('No pudimos iniciar sesión con Google. Intenta de nuevo.');
    }
  };

  const cerrarSesion = async () => {
    await signOut(auth).catch(() => undefined);
    setMisSesiones([]);
    setGuardado('');
    setAppView('main');
  };

  // Enlace compartido: #/v/{id}.{token} se abre sin cuenta, solo para leer.
  useEffect(() => {
    const m = window.location.hash.match(/^#\/v\/([\w-]+)\.([\w-]+)$/);
    if (!m) return;
    setSoloLectura(true);
    setStatusText('Abriendo análisis compartido...');
    llamarServidor({ accion: 'ver', id: m[1], token: m[2] }, false)
      .then((d) => { setAutorCompartido(d.sesion.autor || ''); return hidratarSesion(d.sesion); })
      .catch((e) => setErrorCompartido(e.message))
      .finally(() => setStatusText(''));
  }, []);

  // Escape cierra el menú y el cuadro de ingreso
  useEffect(() => {
    const onKey = (e) => {
      if (e.key === 'Escape') { setShowUserMenu(false); setMostrarIngreso(false); }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  // --- Gestión de Pantallas (Modo Múltiple / Lote) ---
  const addScreen = () => {
    setScreens((prev) => {
      if (prev.length >= MAX_SCREENS) {
        showToast(`Máximo ${MAX_SCREENS} pantallas por sesión.`);
        return prev;
      }
      return [...prev, createEmptyScreen(prev.length + 1)];
    });
  };

  const removeScreen = (screenId) => {
    setScreens((prev) => {
      if (prev.length <= 1) return prev;
      const next = prev.filter((s) => s.id !== screenId);
      if (activeScreenIndex >= next.length) {
        setActiveScreenIndex(Math.max(0, next.length - 1));
      }
      return next;
    });
  };

  const updateScreenField = (screenId, updates) => {
    setScreens((prev) => prev.map((s) => (s.id === screenId ? { ...s, ...updates } : s)));
  };

  const processDesignFile = async (screenId, file) => {
    if (!file) return;
    updateScreenField(screenId, { designLoading: true, designProgress: 25, designFileName: file.name });
    try {
      const base64 = await fileToBase64(file);
      const original = await loadImage(base64);
      updateScreenField(screenId, { designProgress: 70, designAnchoOriginal: original.width });
      const compressed = await compressImage(base64);
      updateScreenField(screenId, { designSrc: compressed, designLoading: false, designProgress: 100, analyzed: false, diffSrc: null, aiFindings: [], aiReport: '' });
    } catch (err) {
      updateScreenField(screenId, { designLoading: false, designProgress: 0 });
      showToast('Error al procesar imagen de Figma.');
    }
  };

  const processDevFile = async (screenId, file) => {
    if (!file) return;
    updateScreenField(screenId, { devLoading: true, devProgress: 20, devFileName: file.name });
    try {
      let base64;
      if (file.type.startsWith('video/')) {
        updateScreenField(screenId, { devProgress: 45 });
        base64 = await extractFrameFromVideo(file);
      } else {
        base64 = await fileToBase64(file);
      }
      updateScreenField(screenId, { devProgress: 75 });
      const compressed = await compressImage(base64);
      updateScreenField(screenId, { devSrc: compressed, devLoading: false, devProgress: 100, analyzed: false, diffSrc: null, aiFindings: [], aiReport: '' });
    } catch (err) {
      updateScreenField(screenId, { devLoading: false, devProgress: 0 });
      showToast('Error al procesar archivo del desarrollador.');
    }
  };

  const resetAll = () => {
    setFlowName('');
    setScreens([createEmptyScreen(1)]);
    setActiveScreenIndex(0);
    setSessionId('');
    setGuardado('');
    setShowAnnotations(false);
    setActiveTab('report');
  };

  const readyScreens = screens.filter((s) => s.designSrc && s.devSrc);
  const pendingScreens = screens.filter((s) => s.designSrc && s.devSrc && !s.analyzed);
  const analyzedScreens = screens.filter((s) => s.analyzed);
  const hasResults = analyzedScreens.length > 0;
  const activeScreen = analyzedScreens[activeScreenIndex] || analyzedScreens[0] || screens[0];

  const globalAvgScore = analyzedScreens.length > 0
    ? analyzedScreens.reduce((acc, s) => acc + (s.matchScore || 0), 0) / analyzedScreens.length
    : 0;
  const globalTotalFindings = analyzedScreens.reduce((acc, s) => acc + (s.aiFindings?.length || 0), 0);

  const runAnalysis = async () => {
    if (pendingScreens.length === 0) return;
    setIsProcessing(true);

    try {
      const updatedScreens = [...screens];
      const toProcessIndices = updatedScreens
        .map((s, idx) => (s.designSrc && s.devSrc && !s.analyzed ? idx : -1))
        .filter((idx) => idx !== -1);

      let finishedCount = 0;
      const totalToProcess = toProcessIndices.length;

      setBatchProgress({
        current: 0,
        total: totalToProcess,
        screenName: totalToProcess > 1 ? `${totalToProcess} pantallas en paralelo` : updatedScreens[toProcessIndices[0]].name
      });
      setStatusText(
        totalToProcess > 1
          ? `Analizando ${totalToProcess} pantallas en paralelo (0/${totalToProcess})...`
          : `Analizando ${updatedScreens[toProcessIndices[0]].name}...`
      );

      // Marcar las pantallas pendientes en estado de análisis con barra inicial
      toProcessIndices.forEach((idx) => {
        updatedScreens[idx] = { ...updatedScreens[idx], isAnalyzing: true, analyzeProgress: 20 };
      });
      setScreens([...updatedScreens]);

      // Procesar todas las pantallas pendientes en paralelo para máxima velocidad
      await Promise.all(
        toProcessIndices.map(async (idx) => {
          const current = updatedScreens[idx];
          const { finalDesignSrc, finalDevSrc } = await prepareImages(current.designSrc, current.devSrc);

          updatedScreens[idx] = { ...updatedScreens[idx], analyzeProgress: 55 };
          setScreens([...updatedScreens]);

          // Primero el mapa de píxeles; sus zonas con diferencia guían a la IA
          const diffResult = await performPixelDiff(finalDesignSrc, finalDevSrc, { tolerancia });
          const aiResult = current.esEjemplo
            ? ejemploHallazgos()
            : await runClaudeQA(finalDesignSrc, finalDevSrc, Number(anchoCss) || ANCHO_CELULAR, diffResult.regiones, diffResult.altoImagen);

          updatedScreens[idx] = {
            ...current,
            designProcessedSrc: finalDesignSrc,
            devProcessedSrc: finalDevSrc,
            diffSrc: diffResult?.diffDataUrl || null,
            matchScore: diffResult?.matchPct || 0,
            diffBox: diffResult?.diffBox || null,
            zonas: diffResult?.zonas || null,
            alineacion: diffResult?.alineacion || null,
            aiReport: aiResult?.report || '',
            aiFindings: aiResult?.findings || [],
            observationMsg: aiResult?.observationMsg || '',
            annotations: aiResult?.annotations || [],
            isAnalyzing: false,
            analyzeProgress: 100,
            analyzed: true
          };

          finishedCount += 1;
          setBatchProgress({ current: finishedCount, total: totalToProcess, screenName: current.name });
          setStatusText(`Completado ${finishedCount} de ${totalToProcess} pantallas...`);
          setScreens([...updatedScreens]);
        })
      );

      const completed = updatedScreens.filter((s) => s.analyzed);
      const sessionTitle = flowName.trim() || (completed.length > 1 ? `Flujo (${completed.length} pantallas)` : completed[0]?.name || 'Revisión QA');
      setActiveScreenIndex(0);

      // Con cuenta, el análisis queda guardado; sin cuenta, se avisa cómo conservarlo.
      if (user) {
        const idGuardado = await guardarSesion(completed, sessionTitle, sessionId);
        if (idGuardado) setSessionId(idGuardado);
      } else {
        setGuardado('');
      }

      setStatusText('Completado');
      setActiveTab('report'); // Siempre aterrizar en Reporte de IA
    } catch (error) {
      console.error(error);
      setStatusText('Error durante el análisis.');
      showToast('Ocurrió un error durante el análisis.');
    } finally {
      setIsProcessing(false);
      setBatchProgress(null);
    }
  };

  // Recorte local instantáneo de bordes negros (letterboxing) sin llamada extra de red
  const autoCropBlackBorders = async (imgSrc) => {
    const img = await loadImage(imgSrc);
    const w = img.width;
    const h = img.height;
    const canvas = document.createElement('canvas');
    canvas.width = w;
    canvas.height = h;
    const ctx = canvas.getContext('2d', { willReadFrequently: true });
    ctx.drawImage(img, 0, 0);
    const { data } = ctx.getImageData(0, 0, w, h);

    const isDarkPixel = (x, y) => {
      const idx = (y * w + x) * 4;
      return data[idx] < 18 && data[idx + 1] < 18 && data[idx + 2] < 18;
    };
    const isDarkRow = (y) => {
      for (let x = 0; x < w; x += 4) {
        if (!isDarkPixel(x, y)) return false;
      }
      return true;
    };
    const isDarkCol = (x, top, bottom) => {
      for (let y = top; y <= bottom; y += 4) {
        if (!isDarkPixel(x, y)) return false;
      }
      return true;
    };

    let top = 0;
    while (top < h - 1 && isDarkRow(top)) top++;
    let bottom = h - 1;
    while (bottom > top && isDarkRow(bottom)) bottom--;
    let left = 0;
    while (left < w - 1 && isDarkCol(left, top, bottom)) left++;
    let right = w - 1;
    while (right > left && isDarkCol(right, top, bottom)) right--;

    const cropW = right - left + 1;
    const cropH = bottom - top + 1;

    // Solo recortar si efectivamente había bordes negros y queda un área útil válida (>40%)
    if (cropW > w * 0.4 && cropH > h * 0.4 && (cropW < w - 4 || cropH < h - 4)) {
      const out = document.createElement('canvas');
      out.width = cropW;
      out.height = cropH;
      out.getContext('2d').drawImage(img, left, top, cropW, cropH, 0, 0, cropW, cropH);
      return out.toDataURL('image/jpeg', 0.8);
    }
    return imgSrc;
  };

  const prepareImages = async (designImageSrc, devImageSrc) => {
    const croppedDevSrc = await autoCropBlackBorders(devImageSrc);
    const [designImg, devImg] = await Promise.all([
      loadImage(designImageSrc),
      loadImage(croppedDevSrc)
    ]);

    const targetWidth = Math.min(designImg.width, 800);
    const designScale = targetWidth / designImg.width;
    const designHeight = Math.round(designImg.height * designScale);
    const devScale = targetWidth / devImg.width;
    const devHeight = Math.round(devImg.height * devScale);
    const canvasHeight = Math.max(designHeight, devHeight);

    const canvasDev = document.createElement('canvas');
    canvasDev.width = targetWidth;
    canvasDev.height = canvasHeight;
    const ctxDev = canvasDev.getContext('2d');
    ctxDev.fillStyle = '#ffffff';
    ctxDev.fillRect(0, 0, canvasDev.width, canvasDev.height);
    ctxDev.drawImage(devImg, 0, 0, targetWidth, devHeight);
    const finalDevSrc = canvasDev.toDataURL('image/jpeg', 0.78);

    const canvasDes = document.createElement('canvas');
    canvasDes.width = targetWidth;
    canvasDes.height = canvasHeight;
    const ctxDes = canvasDes.getContext('2d');
    ctxDes.fillStyle = '#ffffff';
    ctxDes.fillRect(0, 0, canvasDes.width, canvasDes.height);
    ctxDes.drawImage(designImg, 0, 0, targetWidth, designHeight);
    const finalDesignSrc = canvasDes.toDataURL('image/jpeg', 0.78);

    return { finalDesignSrc, finalDevSrc };
  };

  /**
   * Compara diseño (src1) y desarrollo (src2).
   * - Alinea el desarrollo: busca el desfase (hasta ±48 px vertical y ±16 px horizontal) que más lo acerca al diseño.
   * - El puntaje cuenta zonas de 16×16 px con contenido: coincide la zona si menos del 6 % de sus píxeles difiere.
   * - Devuelve el mapa de diferencias (rojo: solo en el diseño, cian: solo en el desarrollo).
   */
  const performPixelDiff = async (src1, src2, opciones = {}) => {
    const tol = opciones.tolerancia ?? 30;
    const img1 = await loadImage(src1);
    const img2 = await loadImage(src2);

    const width = img1.width;
    const height = img1.height;
    const lienzo = () => {
      const c = document.createElement('canvas');
      c.width = width;
      c.height = height;
      const x = c.getContext('2d', { willReadFrequently: true });
      x.fillStyle = '#ffffff';
      x.fillRect(0, 0, width, height);
      return { c, x };
    };
    const A = lienzo();
    A.x.drawImage(img1, 0, 0);
    const Bsin = lienzo();
    Bsin.x.drawImage(img2, 0, 0);

    // 1) Alineación (solo si no viene fijada, p. ej. al reabrir un análisis guardado)
    let alineacion = opciones.alineacion ?? null;
    if (!alineacion) {
      const E = 4;
      const sw = Math.floor(width / E), sh = Math.floor(height / E);
      const reducir = (cv) => {
        const t = document.createElement('canvas');
        t.width = sw; t.height = sh;
        const tx = t.getContext('2d', { willReadFrequently: true });
        tx.drawImage(cv, 0, 0, sw, sh);
        const d = tx.getImageData(0, 0, sw, sh).data;
        const g = new Float32Array(sw * sh);
        for (let i = 0; i < g.length; i++) g[i] = 0.299 * d[i * 4] + 0.587 * d[i * 4 + 1] + 0.114 * d[i * 4 + 2];
        return g;
      };
      const ga = reducir(A.c), gb = reducir(Bsin.c);
      const error = (dx, dy) => {
        let suma = 0, n = 0;
        for (let y = 0; y < sh; y += 2) {
          const y2 = y + dy;
          if (y2 < 0 || y2 >= sh) continue;
          for (let x = 0; x < sw; x += 2) {
            const x2 = x + dx;
            if (x2 < 0 || x2 >= sw) continue;
            suma += Math.abs(ga[y * sw + x] - gb[y2 * sw + x2]);
            n++;
          }
        }
        return n > sw * sh * 0.1 ? suma / n : Infinity;
      };
      const base = error(0, 0);
      let mejor = { dx: 0, dy: 0, e: base };
      for (let dy = -12; dy <= 12; dy++) {
        for (let dx = -4; dx <= 4; dx++) {
          const e = error(dx, dy);
          if (e < mejor.e) mejor = { dx, dy, e };
        }
      }
      // Solo se corrige si mejora de forma clara; así no se "maquilla" una diferencia real.
      alineacion = mejor.e < base * 0.85 ? { dx: mejor.dx * E, dy: mejor.dy * E } : { dx: 0, dy: 0 };
    }

    // El desarrollo se mueve por -(desfase): lo que está en (x+dx, y+dy) del desarrollo corresponde a (x, y) del diseño.
    const B = lienzo();
    B.x.drawImage(img2, -alineacion.dx, -alineacion.dy);

    // 2) Diferencias
    const diffCanvas = document.createElement('canvas');
    diffCanvas.width = width;
    diffCanvas.height = height;
    const diffCtx = diffCanvas.getContext('2d');
    const imgData1 = A.x.getImageData(0, 0, width, height);
    const imgData2 = B.x.getImageData(0, 0, width, height);
    const diffData = diffCtx.createImageData(width, height);

    const CELDA = 16;
    const cw = Math.ceil(width / CELDA), ch = Math.ceil(height / CELDA);
    const conContenido = new Uint8Array(cw * ch);
    const difiere = new Uint16Array(cw * ch);
    const gridSize = 60;
    const grid = {};
    let maxGridCount = 0;
    let maxGridKey = null;

    for (let y = 0; y < height; y++) {
      for (let x = 0; x < width; x++) {
        const i = (y * width + x) * 4;
        const lum1 = 0.299 * imgData1.data[i] + 0.587 * imgData1.data[i + 1] + 0.114 * imgData1.data[i + 2];
        const lum2 = 0.299 * imgData2.data[i] + 0.587 * imgData2.data[i + 1] + 0.114 * imgData2.data[i + 2];

        // Anaglifo: el desarrollo en el canal rojo, el diseño en verde y azul.
        diffData.data[i] = lum2;
        diffData.data[i + 1] = lum1;
        diffData.data[i + 2] = lum1;
        diffData.data[i + 3] = 255;

        const c = Math.floor(y / CELDA) * cw + Math.floor(x / CELDA);
        if (lum1 < 245 || lum2 < 245) conContenido[c] = 1;
        if (Math.abs(lum1 - lum2) > tol) {
          difiere[c]++;
          const key = `${Math.floor(x / gridSize)},${Math.floor(y / gridSize)}`;
          grid[key] = (grid[key] || 0) + 1;
          if (grid[key] > maxGridCount) {
            maxGridCount = grid[key];
            maxGridKey = { gx: Math.floor(x / gridSize), gy: Math.floor(y / gridSize) };
          }
        }
      }
    }

    diffCtx.putImageData(diffData, 0, 0);
    const diffDataUrl = diffCanvas.toDataURL('image/jpeg', 0.8);

    let total = 0, malas = 0;
    for (let c = 0; c < conContenido.length; c++) {
      if (!conContenido[c]) continue;
      total++;
      if (difiere[c] > CELDA * CELDA * 0.06) malas++;
    }
    const matchPct = total > 0 ? ((total - malas) / total) * 100 : 100;

    // Zonas con diferencia: celdas vecinas que difieren se agrupan en un recuadro (hasta 12, las más grandes).
    const mal = new Uint8Array(cw * ch);
    for (let c = 0; c < mal.length; c++) if (conContenido[c] && difiere[c] > CELDA * CELDA * 0.06) mal[c] = 1;
    const visto = new Uint8Array(cw * ch);
    const regiones = [];
    for (let c0 = 0; c0 < mal.length; c0++) {
      if (!mal[c0] || visto[c0]) continue;
      const pila = [c0];
      visto[c0] = 1;
      let minx = cw, miny = ch, maxx = 0, maxy = 0, peso = 0;
      while (pila.length) {
        const c = pila.pop();
        const cx = c % cw, cy = Math.floor(c / cw);
        peso++;
        if (cx < minx) minx = cx;
        if (cx > maxx) maxx = cx;
        if (cy < miny) miny = cy;
        if (cy > maxy) maxy = cy;
        for (let dy = -1; dy <= 1; dy++) {
          for (let dx = -1; dx <= 1; dx++) {
            const nx = cx + dx, ny = cy + dy;
            if (nx < 0 || ny < 0 || nx >= cw || ny >= ch) continue;
            const n = ny * cw + nx;
            if (mal[n] && !visto[n]) { visto[n] = 1; pila.push(n); }
          }
        }
      }
      regiones.push({
        x: (minx * CELDA / width) * 100,
        y: (miny * CELDA / height) * 100,
        w: ((maxx - minx + 1) * CELDA / width) * 100,
        h: ((maxy - miny + 1) * CELDA / height) * 100,
        peso
      });
    }
    regiones.sort((a, b) => b.peso - a.peso);

    let computedDiffBox = null;
    if (maxGridKey && maxGridCount > 20) {
      computedDiffBox = {
        x: (maxGridKey.gx * gridSize / width) * 100,
        y: (maxGridKey.gy * gridSize / height) * 100,
        w: (gridSize * 1.5 / width) * 100,
        h: (gridSize * 1.5 / height) * 100
      };
    }

    return { matchPct, diffDataUrl, diffBox: computedDiffBox, zonas: { total, difieren: malas }, alineacion, regiones: regiones.slice(0, 12), altoImagen: height };
  };

  /** Recalcula el mapa de diferencias de una pantalla con otra sensibilidad (sin volver a alinear ni gastar IA). */
  const recalcularSensibilidad = async (screen, valor) => {
    const d = await performPixelDiff(screen.designProcessedSrc || screen.designSrc, screen.devProcessedSrc || screen.devSrc, { tolerancia: valor, alineacion: screen.alineacion || { dx: 0, dy: 0 } });
    updateScreenField(screen.id, { matchScore: d.matchPct, diffSrc: d.diffDataUrl, diffBox: d.diffBox, zonas: d.zonas });
  };

  const runClaudeQA = async (finalDesignSrc, finalDevSrc, anchoReal, regiones, altoImagen) => {
    const vacio = (report) => ({ report, findings: [], observationMsg: '', annotations: [] });
    if (!user) return vacio('Inicia sesión con Google para usar el análisis de IA. El Pixel Diff funciona sin iniciar sesión.');
    try {
      const token = await user.getIdToken();
      const response = await fetch(`${FUNCIONES}/qaVisual`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'X-Forma-Token': token },
        body: JSON.stringify({ diseno: finalDesignSrc.split(',')[1], desarrollo: finalDevSrc.split(',')[1], anchoImagen: (await loadImage(finalDesignSrc)).width, anchoCss: anchoReal || null, altoImagen: altoImagen || null, regiones: (regiones || []).map(({ x, y, w, h }) => ({ x, y, w, h })) })
      });
      const data = await response.json().catch(() => ({}));
      if (!response.ok) return vacio(data.error || 'No pudimos completar el análisis de IA.');
      const parsed = JSON.parse(data.text);
      return {
        report: (parsed.findings || []).length ? '' : 'Sin diferencias relevantes entre el diseño y el desarrollo.',
        findings: parsed.findings || [],
        observationMsg: parsed.criticalObservation || 'Revisar diferencias resaltadas.',
        annotations: parsed.annotations || []
      };
    } catch (e) {
      console.error('Error de IA:', e);
      return vacio('Error de conexión al analizar con IA.');
    }
  };

  /** Crea (o reutiliza) el enlace de solo lectura de este análisis y lo copia. */
  const saveAndShareSession = async () => {
    if (!user) {
      pedirIngreso('Para compartir un análisis necesitas iniciar sesión: así queda guardado y puedes retirar el enlace cuando quieras.');
      return;
    }
    if (!analyzedScreens.length) {
      showToast('Primero ejecuta un análisis para compartir.');
      return;
    }
    try {
      let id = sessionId;
      if (!id || guardado !== 'ok') {
        id = await guardarSesion(analyzedScreens, flowName.trim() || analyzedScreens[0]?.name || 'Revisión QA', sessionId);
        if (!id) throw new Error('No se pudo guardar el análisis. Intenta de nuevo en un momento.');
        setSessionId(id);
      }
      const { token } = await llamarServidor({ accion: 'compartir', id, activar: true });
      const url = `${window.location.origin}${window.location.pathname}#/v/${id}.${token}`;
      try {
        await navigator.clipboard.writeText(url);
        showToast('Enlace copiado. Quien lo abra verá este análisis sin necesitar cuenta; puedes retirarlo desde Mis análisis.');
      } catch {
        window.prompt('Copia este enlace:', url);
      }
    } catch (e) {
      showToast(e.message || 'No pudimos crear el enlace.');
    }
  };

  const loadDashboard = async () => {
    setAppView('dashboard');
    if (!user) return;
    setDashLoading(true);
    setDashError('');
    try {
      const d = await llamarServidor({ accion: 'listar' });
      setMisSesiones(d.sesiones || []);
    } catch (e) {
      setDashError(e.message || 'No pudimos cargar tus análisis.');
    } finally {
      setDashLoading(false);
    }
  };

  const abrirMia = async (id) => {
    try {
      const d = await llamarServidor({ accion: 'abrir', id });
      await hidratarSesion(d.sesion);
      setAppView('main');
    } catch (e) {
      showToast(e.message || 'No pudimos abrir ese análisis.');
    }
  };

  const borrarMia = async (id) => {
    if (!window.confirm('¿Borrar este análisis? No se puede deshacer y su enlace compartido dejará de funcionar.')) return;
    try {
      await llamarServidor({ accion: 'borrar', id });
      setMisSesiones((prev) => prev.filter((x) => x.id !== id));
      if (id === sessionId) setSessionId('');
    } catch (e) {
      showToast(e.message || 'No pudimos borrarlo.');
    }
  };

  const dejarDeCompartir = async (id) => {
    try {
      await llamarServidor({ accion: 'compartir', id, activar: false });
      setMisSesiones((prev) => prev.map((x) => (x.id === id ? { ...x, compartido: false } : x)));
      showToast('Listo: el enlace dejó de funcionar.');
    } catch (e) {
      showToast(e.message || 'No pudimos retirar el enlace.');
    }
  };

  const dashStats = {
    totalQAs: misSesiones.length,
    avgScore: misSesiones.length > 0 ? (misSesiones.reduce((acc, x) => acc + (x.puntaje || 0), 0) / misSesiones.length).toFixed(1) : 0,
    totalIssues: misSesiones.reduce((acc, x) => acc + (x.hallazgos || 0), 0),
    recent: misSesiones
  };

  /** Dos pantallas de muestra (diseño y desarrollo con diferencias) para ver la herramienta funcionar sin subir nada. */
  const cargarEjemplo = () => {
    const dibujar = (dev) => {
      const c = document.createElement('canvas');
      c.width = 360; c.height = 640;
      const x = c.getContext('2d');
      x.fillStyle = '#ffffff'; x.fillRect(0, 0, 360, 640);
      x.fillStyle = '#5b4de0'; x.fillRect(0, 0, 360, 72);
      x.fillStyle = '#ffffff'; x.font = '700 20px Inter, sans-serif'; x.fillText('Mi cuenta', 20, 44);
      x.fillStyle = '#1d1d27'; x.font = `700 ${dev ? 22 : 26}px Inter, sans-serif`; x.fillText('Hola, Camila', 20, dev ? 124 : 118);
      x.fillStyle = '#5d5d6d'; x.font = '400 14px Inter, sans-serif'; x.fillText('Estos son tus movimientos de hoy', 20, dev ? 156 : 148);
      for (let i = 0; i < 3; i++) {
        const y = 190 + i * 96;
        x.fillStyle = '#f6f6f9'; x.fillRect(20, y, 320, 80);
        x.fillStyle = dev && i === 1 ? '#c2312f' : '#5b4de0'; x.beginPath(); x.arc(52, y + 40, 16, 0, Math.PI * 2); x.fill();
        x.fillStyle = '#1d1d27'; x.font = '600 15px Inter, sans-serif'; x.fillText(['Supermercado', 'Transferencia', 'Farmacia'][i], 84, y + 36);
        x.fillStyle = '#6e6e7d'; x.font = '400 13px Inter, sans-serif'; x.fillText(dev && i === 2 ? 'Hoy 09:15' : ['Hoy 10:42', 'Hoy 09:58', 'Ayer 19:20'][i], 84, y + 58);
        x.fillStyle = '#1d1d27'; x.font = '700 15px Inter, sans-serif'; x.fillText(['-$24.990', '-$50.000', '-$8.450'][i], 252, y + 46);
      }
      x.fillStyle = dev ? '#7466e8' : '#5b4de0';
      const r = dev ? 4 : 12;
      x.beginPath(); x.roundRect(20, 520, 320, dev ? 44 : 52, r); x.fill();
      x.fillStyle = '#ffffff'; x.font = '700 16px Inter, sans-serif'; x.textAlign = 'center'; x.fillText('Ver todos los movimientos', 180, dev ? 548 : 552);
      return c.toDataURL('image/jpeg', 0.85);
    };
    setScreens([{ ...createEmptyScreen(1), name: 'Ejemplo: Mi cuenta', esEjemplo: true, designSrc: dibujar(false), devSrc: dibujar(true), designFileName: 'diseno-ejemplo.jpg', devFileName: 'desarrollo-ejemplo.jpg' }]);
    setFlowName('Ejemplo');
  };

  const downloadPDF = () => {
    window.print();
  };

  // Slider interaction logic
  const updateSliderPosition = (e) => {
    if (!sliderRef.current) return;
    const rect = sliderRef.current.getBoundingClientRect();

    // Soportar eventos de ratón y táctiles
    let clientX = 0;
    if (e.touches && e.touches.length > 0) {
      clientX = e.touches[0].clientX;
    } else if (e.clientX !== undefined) {
      clientX = e.clientX;
    } else {
      return;
    }

    const x = Math.max(0, Math.min(clientX - rect.left, rect.width));
    setSliderPos((x / rect.width) * 100);
  };

  useEffect(() => {
    const handleMouseUp = () => setIsDraggingSlider(false);
    const handleMouseMove = (e) => {
      if (isDraggingSlider) {
        // Prevenir el comportamiento por defecto (selección de texto/arrastre de imagen)
        if (e.cancelable) e.preventDefault();
        updateSliderPosition(e);
      }
    };

    if (isDraggingSlider) {
      window.addEventListener('mouseup', handleMouseUp);
      window.addEventListener('mousemove', handleMouseMove, { passive: false });
      window.addEventListener('touchend', handleMouseUp);
      window.addEventListener('touchmove', handleMouseMove, { passive: false });
    }
    return () => {
      window.removeEventListener('mouseup', handleMouseUp);
      window.removeEventListener('mousemove', handleMouseMove);
      window.removeEventListener('touchend', handleMouseUp);
      window.removeEventListener('touchmove', handleMouseMove);
    };
  }, [isDraggingSlider]);

  const handleSliderInteractionStart = (e) => {
    if (e.type === 'mousedown') {
      e.preventDefault();
    }
    setIsDraggingSlider(true);
    updateSliderPosition(e);
  };

  // --- Recuadros numerados de las correcciones sobre la imagen ---
  const hallazgos = ordenarHallazgos(activeScreen?.aiFindings);
  const hayRegiones = hallazgos.some((f) => f.region);
  const irAHallazgo = (i) => {
    setHallazgoActivo(i);
    setFiltroCategoria('todas');
    setActiveTab('report');
    setTimeout(() => document.getElementById(`hallazgo-${i}`)?.scrollIntoView({ behavior: 'smooth', block: 'center' }), 60);
  };
  const renderMarcas = () => hallazgos.map((f, i) => {
    if (!f.region || (filtroCategoria !== 'todas' && String(f.category || 'otro').toLowerCase() !== filtroCategoria)) return null;
    const sev = severidadDe(f);
    const color = sev === 'alta' ? 'border-red-500 bg-red-500/15' : sev === 'media' ? 'border-amber-500 bg-amber-500/15' : 'border-slate-500 bg-slate-500/10';
    const punto = sev === 'alta' ? 'bg-red-600' : sev === 'media' ? 'bg-amber-600' : 'bg-slate-600';
    // Varias correcciones sobre el mismo recuadro: sus números se ponen en fila para que ninguno tape a otro.
    const repetidos = hallazgos.slice(0, i).filter((g) => g.region && g.region.x === f.region.x && g.region.y === f.region.y && g.region.w === f.region.w && g.region.h === f.region.h).length;
    return (
      <div
        key={i}
        className={`absolute z-20 border-2 rounded-sm pointer-events-none ${color} ${hallazgoActivo === i ? 'ring-2 ring-indigo-600' : ''}`}
        style={{ left: `${f.region.x}%`, top: `${f.region.y}%`, width: `${Math.max(f.region.w, 2)}%`, height: `${Math.max(f.region.h, 1.5)}%` }}
      >
        {/* El recuadro deja pasar el arrastre del deslizador; solo el número es pulsable */}
        <button
          type="button"
          onMouseDown={(e) => e.stopPropagation()}
          onTouchStart={(e) => e.stopPropagation()}
          onClick={(e) => { e.stopPropagation(); irAHallazgo(i); }}
          className={`pointer-events-auto absolute -top-2.5 w-5 h-5 rounded-full text-[10px] font-bold text-white flex items-center justify-center ${punto}`}
          style={{ left: -10 + repetidos * 22 }}
          aria-label={`Corrección ${i + 1}: ${f.title}`}
          title={f.title}
        >
          {i + 1}
        </button>
      </div>
    );
  });

  // --- UI Components ---
  return (
    <div className="min-h-screen bg-slate-50 text-slate-900 font-sans">
      {/* Ingreso con Google: solo aparece cuando hace falta (IA, guardar, compartir) */}
      {mostrarIngreso && (
        <div className="fixed inset-0 bg-slate-900/60 backdrop-blur-sm z-50 flex items-center justify-center p-4 print:hidden" onClick={() => setMostrarIngreso(false)}>
          <div role="dialog" aria-modal="true" aria-labelledby="titulo-ingreso" className="bg-white rounded-2xl max-w-md w-full p-6 shadow-2xl border border-slate-200" onClick={(e) => e.stopPropagation()}>
            <div className="flex items-center space-x-3 mb-4">
              <div className="bg-indigo-100 text-indigo-600 p-2.5 rounded-xl">
                <User size={24} />
              </div>
              <div>
                <h2 id="titulo-ingreso" className="text-lg font-bold text-slate-900">Inicia sesión para continuar</h2>
                <p className="text-xs text-slate-500">Con tu cuenta de Google. Sin contraseñas.</p>
              </div>
            </div>
            <p className="text-sm text-slate-600 mb-4">{motivoIngreso}</p>
            {loginError && <p className="text-xs text-red-600 font-medium mb-3" role="alert">{loginError}</p>}
            <div className="flex items-center justify-between gap-3">
              <button type="button" onClick={() => setMostrarIngreso(false)} className="px-4 py-2.5 text-sm font-medium text-slate-600 hover:bg-slate-100 rounded-xl transition-colors">
                Ahora no
              </button>
              <button type="button" autoFocus onClick={loginConGoogle} className="px-5 py-2.5 text-sm font-bold bg-indigo-600 hover:bg-indigo-700 text-white rounded-xl shadow-sm transition-colors">
                Entrar con Google
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Nav Header */}
      <header className="bg-white border-b border-slate-200 px-4 sm:px-6 py-4 flex flex-wrap justify-between items-center gap-3 print:hidden">
        <div className="flex items-center gap-4">
          <a href="https://formadigital.cl/" className="inline-flex items-center gap-2 no-underline text-slate-900" title="Volver a Forma">
            <svg viewBox="0 0 24 24" width="26" height="26" aria-hidden="true">
              <path d="M7.5 3.3h9a4.2 4.2 0 0 1 4.2 4.2v9a4.2 4.2 0 0 1-4.2 4.2h-9a4.2 4.2 0 0 1-4.2-4.2v-9a4.2 4.2 0 0 1 4.2-4.2Z" fill="none" stroke="#5b4de0" strokeWidth="3.1" strokeLinejoin="round" />
              <circle cx="16" cy="12" r="2.4" fill="#5b4de0" />
            </svg>
            <span className="font-bold text-xl leading-none tracking-tight" style={{ letterSpacing: '-0.04em' }}>forma</span>
            <span className="font-medium text-slate-500" style={{ fontSize: '8.5px', letterSpacing: '0.22em' }}>DIGITAL</span>
          </a>
          <span className="hidden sm:block h-7 w-px bg-slate-200" />
          <div>
            <h1 className="text-lg font-bold text-slate-900 leading-tight">QA Visual</h1>
            <p className="text-xs text-slate-500">Diseño vs. desarrollo, con IA</p>
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-2 sm:gap-3">
          {/* Cuenta: con sesión abre un menú; sin sesión invita a entrar */}
          {!soloLectura && (
            <div className="relative">
              <button
                onClick={() => {
                  if (user) { setShowUserMenu((v) => !v); return; }
                  pedirIngreso('Con tu cuenta puedes usar el análisis de IA, guardar tus análisis y compartirlos con un enlace.');
                }}
                aria-haspopup={user ? 'menu' : undefined}
                aria-expanded={user ? showUserMenu : undefined}
                className="flex items-center space-x-2 px-3 py-2 bg-indigo-50 hover:bg-indigo-100 text-indigo-700 border border-indigo-200 rounded-lg text-sm font-semibold transition-colors"
                title={user ? 'Tu cuenta' : 'Iniciar sesión'}
              >
                <User size={16} />
                <span className="max-w-[140px] truncate">{currentProfile ? currentProfile.name : 'Iniciar sesión'}</span>
                {user && <ChevronDown size={14} className="opacity-60" />}
              </button>
              {user && showUserMenu && (
                <>
                  <div className="fixed inset-0 z-30" onClick={() => setShowUserMenu(false)} />
                  <div role="menu" className="absolute right-0 mt-2 w-64 bg-white border border-slate-200 rounded-xl shadow-lg z-40 p-2">
                    <div className="px-3 py-2 border-b border-slate-100 mb-1">
                      <div className="text-sm font-bold text-slate-900 truncate">{currentProfile?.name}</div>
                      <div className="text-xs text-slate-500 truncate">{currentProfile?.email}</div>
                    </div>
                    <button
                      role="menuitem"
                      onClick={() => { setShowUserMenu(false); cerrarSesion(); }}
                      className="w-full flex items-center space-x-2 px-3 py-2 rounded-lg text-sm font-semibold text-red-600 hover:bg-red-50 transition-colors"
                    >
                      <LogOut size={16} />
                      <span>Cerrar sesión</span>
                    </button>
                  </div>
                </>
              )}
            </div>
          )}

          {!soloLectura && (
            <button
              onClick={() => appView === 'dashboard' ? setAppView('main') : loadDashboard()}
              className="flex items-center space-x-2 px-4 py-2 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-md font-medium transition-colors"
            >
              {appView === 'dashboard' ? <SplitSquareHorizontal size={18} /> : <BarChart3 size={18} />}
              <span>{appView === 'dashboard' ? 'Volver al análisis' : 'Mis análisis'}</span>
            </button>
          )}

          {hasResults && appView === 'main' && (
            <>
              {!soloLectura && (
                <button onClick={resetAll} className="flex items-center space-x-2 px-4 py-2 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-md font-medium transition-colors">
                  <PlusCircle size={18} />
                  <span>Nuevo análisis</span>
                </button>
              )}
              <button onClick={downloadPDF} className="flex items-center space-x-2 px-4 py-2 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-md font-medium transition-colors">
                <Download size={18} />
                <span>Exportar PDF</span>
              </button>
              {!soloLectura && (
                <button onClick={saveAndShareSession} className="flex items-center space-x-2 px-4 py-2 bg-indigo-600 hover:bg-indigo-700 text-white rounded-md font-medium transition-colors">
                  <Share2 size={18} />
                  <span>Compartir enlace</span>
                </button>
              )}
            </>
          )}
        </div>
      </header>

      {/* Share Notification Alert */}
      {shareMessage && (
        <div className="fixed top-20 right-6 bg-emerald-100 text-emerald-800 border border-emerald-200 px-4 py-3 rounded-lg shadow-lg z-50 flex items-center space-x-2 animate-in fade-in slide-in-from-top-4 print:hidden">
          <CheckCircle2 size={20} />
          <span className="font-medium">{shareMessage}</span>
        </div>
      )}

      <main className="max-w-6xl mx-auto p-4 sm:p-6 space-y-6">
        {appView === 'dashboard' ? (
          <div className="space-y-6 animate-in fade-in pb-12">
            <h2 className="text-2xl font-bold text-slate-800 flex items-center">
              <BarChart3 className="mr-3 text-indigo-600" size={28} />
              Mis análisis
            </h2>

            {!user ? (
              <div className="bg-white p-10 rounded-2xl border border-slate-200 shadow-sm text-center">
                <p className="text-slate-600 mb-4">Inicia sesión para ver, reabrir y compartir tus análisis guardados.</p>
                <button onClick={() => pedirIngreso('Tus análisis se guardan en tu cuenta de Google.')} className="px-5 py-2.5 text-sm font-bold bg-indigo-600 hover:bg-indigo-700 text-white rounded-xl shadow-sm transition-colors">
                  Entrar con Google
                </button>
              </div>
            ) : dashLoading ? (
              <div className="flex justify-center items-center py-20 text-slate-500">
                <RefreshCw className="animate-spin mr-3" size={24} /> Cargando tus análisis...
              </div>
            ) : dashError ? (
              <div className="p-6 text-center text-red-600 bg-red-50 border border-red-200 rounded-xl" role="alert">{dashError}</div>
            ) : (
              <>
                <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
                  <div className="bg-white p-6 rounded-2xl border border-slate-200 shadow-sm flex flex-col items-center justify-center text-center">
                    <div className="text-sm font-bold text-slate-500 uppercase tracking-wider mb-2">Análisis guardados</div>
                    <div className="text-5xl font-black text-indigo-600">{dashStats.totalQAs}</div>
                  </div>
                  <div className="bg-white p-6 rounded-2xl border border-slate-200 shadow-sm flex flex-col items-center justify-center text-center">
                    <div className="text-sm font-bold text-slate-500 uppercase tracking-wider mb-2">Coincidencia promedio</div>
                    <div className="text-5xl font-black" style={{ color: dashStats.avgScore > 90 ? '#059669' : dashStats.avgScore > 75 ? '#d97706' : '#dc2626' }}>
                      {dashStats.avgScore}%
                    </div>
                  </div>
                  <div className="bg-white p-6 rounded-2xl border border-slate-200 shadow-sm flex flex-col items-center justify-center text-center">
                    <div className="text-sm font-bold text-slate-500 uppercase tracking-wider mb-2">Defectos detectados</div>
                    <div className="text-5xl font-black text-red-500">{dashStats.totalIssues}</div>
                  </div>
                </div>

                <div className="bg-white rounded-2xl border border-slate-200 shadow-sm overflow-hidden mt-8">
                  <div className="px-6 py-4 border-b border-slate-200 bg-slate-50">
                    <h3 className="font-bold text-slate-800 flex items-center">
                      <List className="mr-2 text-indigo-600" size={20} /> Tus revisiones
                    </h3>
                  </div>
                  <div className="divide-y divide-slate-100">
                    {dashStats.recent.map((sesion) => (
                      <div key={sesion.id} className="px-6 py-5 flex flex-col md:flex-row md:items-center justify-between hover:bg-slate-50 transition-colors gap-4">
                        <div>
                          <div className="font-bold text-slate-800 text-base flex flex-wrap items-center gap-2">
                            <span>{sesion.nombre}</span>
                            {sesion.pantallasN > 1 && (
                              <span className="text-xs font-semibold px-2 py-0.5 rounded-full bg-indigo-100 text-indigo-700">{sesion.pantallasN} pantallas</span>
                            )}
                            {sesion.compartido && (
                              <span className="text-xs font-semibold px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-700">Compartido</span>
                            )}
                          </div>
                          <div className="text-sm text-slate-500 flex items-center gap-1 mt-1">
                            <Calendar size={13} className="text-slate-400" />
                            {sesion.actualizada ? new Date(sesion.actualizada).toLocaleString('es-CL') : 'Fecha desconocida'}
                          </div>
                        </div>
                        <div className="flex flex-wrap items-center gap-4">
                          <div className="text-right">
                            <div className="font-black text-lg" style={{ color: sesion.puntaje > 90 ? '#059669' : sesion.puntaje > 75 ? '#d97706' : '#dc2626' }}>
                              {Number(sesion.puntaje || 0).toFixed(1)}% de coincidencia
                            </div>
                            <div className="text-sm font-medium text-slate-500">{sesion.hallazgos || 0} defectos</div>
                          </div>
                          <button onClick={() => abrirMia(sesion.id)} className="px-4 py-2 bg-white border border-indigo-200 text-indigo-700 hover:bg-indigo-50 rounded-lg text-sm font-bold transition-colors shadow-sm">
                            Abrir
                          </button>
                          {sesion.compartido && (
                            <button onClick={() => dejarDeCompartir(sesion.id)} className="px-3 py-2 text-sm font-semibold text-slate-600 hover:bg-slate-100 rounded-lg transition-colors">
                              Dejar de compartir
                            </button>
                          )}
                          <button onClick={() => borrarMia(sesion.id)} className="p-2 text-slate-400 hover:text-red-600 hover:bg-red-50 rounded-lg transition-colors" aria-label={`Borrar ${sesion.nombre}`} title="Borrar">
                            <Trash2 size={16} />
                          </button>
                        </div>
                      </div>
                    ))}
                    {dashStats.recent.length === 0 && (
                      <div className="p-12 text-center text-slate-500 text-base">Aún no tienes análisis guardados. Haz uno y quedará aquí.</div>
                    )}
                  </div>
                </div>
              </>
            )}
          </div>
        ) : (
          <>
            {/* PDF Only Header */}
            <div className="hidden print:block mb-8">
              <h2 className="text-2xl font-bold text-slate-800 border-b pb-2">
                QA Visual · Forma Digital — {flowName || 'Análisis'}
              </h2>
              <p className="text-slate-500 mt-2">
                Usuario: {currentProfile?.name || 'Sin cuenta'} • Generado el {new Date().toLocaleString()}
              </p>
            </div>

            {soloLectura && (
              <div className="bg-indigo-50 border border-indigo-200 text-indigo-900 rounded-xl p-4 flex flex-wrap items-center justify-between gap-3 print:hidden">
                <span className="text-sm font-medium">
                  {errorCompartido
                    ? errorCompartido
                    : statusText
                      ? statusText
                      : `Estás viendo un análisis compartido${autorCompartido ? ` por ${autorCompartido}` : ''}. Solo lectura.`}
                </span>
                <a href={window.location.pathname} className="text-sm font-bold text-indigo-700 underline">Hacer mi propio análisis</a>
              </div>
            )}
            {!soloLectura && hasResults && !user && (
              <div className="bg-amber-50 border border-amber-200 text-amber-900 rounded-xl p-4 flex flex-wrap items-center justify-between gap-3 print:hidden">
                <span className="text-sm font-medium">Estás sin cuenta: este análisis no se guarda y se pierde al cerrar la página.</span>
                <button onClick={() => pedirIngreso('Con tu cuenta el análisis queda guardado y puedes compartirlo con un enlace.')} className="text-sm font-bold text-amber-900 underline">Iniciar sesión para guardarlo</button>
              </div>
            )}
            {!soloLectura && user && hasResults && guardado && (
              <div className="text-xs text-slate-500 print:hidden" role="status">
                {guardado === 'guardando' ? 'Guardando en tu cuenta...' : guardado === 'ok' ? 'Guardado en tu cuenta.' : 'No pudimos guardarlo en la nube por ahora; el análisis sigue disponible en esta página.'}
              </div>
            )}
            {!soloLectura && (
              <>
            {/* Barra de Nombre de Sesión / Flujo + Agregar Pantalla */}
            <div className="bg-white p-3.5 rounded-xl border border-slate-200 shadow-sm flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3 print:hidden">
              <div className="flex-1 flex items-center space-x-3">
                <span className="text-xs font-bold uppercase tracking-wider text-slate-500 whitespace-nowrap">Nombre del análisis:</span>
                <input
                  type="text"
                  value={flowName}
                  onChange={(e) => setFlowName(e.target.value)}
                  placeholder="Ej: Flujo cuenta de ahorro (opcional)"
                  className="w-full px-3 py-1.5 text-sm bg-slate-50 border border-slate-200 rounded-lg focus:bg-white focus:ring-2 focus:ring-indigo-500 outline-none"
                />
              </div>
              {/* Ajuste técnico: oculto por defecto; el ancho se detecta solo */}
              {mostrarAjusteAncho ? (
                <div className="flex items-center gap-2">
                  <label htmlFor="ancho-css" className="text-xs font-bold uppercase tracking-wider text-slate-500 whitespace-nowrap" title="Cuántos píxeles de ancho tiene la pantalla en Figma (por ejemplo 390). Por defecto 390, un celular estándar. Cámbialo si tu diseño es de tablet o escritorio.">Ancho en Figma (px):</label>
                  <input
                    id="ancho-css"
                    type="number"
                    min="100"
                    max="4000"
                    value={anchoCss}
                    onChange={(e) => setAnchoCss(e.target.value)}
                    placeholder={String(ANCHO_CELULAR)}
                    className="w-20 px-2 py-1.5 text-sm bg-slate-50 border border-slate-200 rounded-lg focus:bg-white focus:ring-2 focus:ring-indigo-500 outline-none"
                  />
                </div>
              ) : (
                <button type="button" onClick={() => setMostrarAjusteAncho(true)} className="text-xs font-semibold text-slate-500 hover:text-indigo-700 underline whitespace-nowrap">
                  Medidas para celular de {anchoCss || ANCHO_CELULAR} px · Cambiar
                </button>
              )}
              {!screens.some((sc) => sc.designSrc || sc.devSrc) && (
                <button onClick={cargarEjemplo} className="flex items-center justify-center px-4 py-2 border border-slate-200 bg-white hover:bg-slate-50 text-slate-700 rounded-lg text-sm font-bold transition-colors whitespace-nowrap">
                  Probar con un ejemplo
                </button>
              )}
              <button
                onClick={addScreen}
                disabled={isProcessing || screens.length >= MAX_SCREENS}
                className={`flex items-center justify-center space-x-2 px-4 py-2 border rounded-lg text-sm font-bold transition-colors whitespace-nowrap ${
                  isProcessing || screens.length >= MAX_SCREENS
                    ? 'bg-slate-100 text-slate-400 border-slate-200 cursor-not-allowed'
                    : 'bg-indigo-50 hover:bg-indigo-100 text-indigo-700 border-indigo-200'
                }`}
              >
                <Plus size={16} />
                <span>
                  {screens.length >= MAX_SCREENS
                    ? `Límite alcanzado (${screens.length}/${MAX_SCREENS})`
                    : `Agregar pantalla (${screens.length}/${MAX_SCREENS})`}
                </span>
              </button>
            </div>

            {/* Lista de Pantallas Adaptativa (1 a 6 pantallas sin scroll excesivo) */}
            {(() => {
              const count = screens.length;
              const isCompact = count >= 2;

              // Escala proporcional del alto según cantidad de pantallas
              const densityMap = {
                1: { listGap: 'space-y-5', cardPad: 'p-5', headerMb: 'pb-2 mb-4', slotH: 'h-44', thumbBox: 'w-full h-full', titleSize: 'text-base' },
                2: { listGap: 'space-y-3', cardPad: 'p-3.5', headerMb: 'pb-1.5 mb-2.5', slotH: 'h-24', thumbBox: 'w-20 h-20', titleSize: 'text-sm' },
                3: { listGap: 'space-y-2', cardPad: 'p-2.5', headerMb: 'pb-1 mb-2', slotH: 'h-[72px]', thumbBox: 'w-14 h-14', titleSize: 'text-sm' },
                4: { listGap: 'space-y-1.5', cardPad: 'p-2', headerMb: 'pb-1 mb-1.5', slotH: 'h-16', thumbBox: 'w-12 h-12', titleSize: 'text-xs' },
                5: { listGap: 'space-y-1.5', cardPad: 'p-2', headerMb: 'pb-1 mb-1.5', slotH: 'h-14', thumbBox: 'w-11 h-11', titleSize: 'text-xs' },
                6: { listGap: 'space-y-1.5', cardPad: 'p-1.5', headerMb: 'pb-1 mb-1', slotH: 'h-12', thumbBox: 'w-10 h-10', titleSize: 'text-xs' }
              };
              const density = densityMap[Math.min(count, MAX_SCREENS)] || densityMap[6];

              return (
                <div className={`${density.listGap} print:hidden`}>
                  {screens.map((screen, idx) => {
                    const analyzedIdx = analyzedScreens.findIndex((s) => s.id === screen.id);
                    const isSelectedResult = hasResults && analyzedIdx !== -1 && analyzedIdx === activeScreenIndex;
                    const score = Math.round(screen.matchScore || 0);
                    const findingsCount = screen.aiFindings?.length || 0;
                    const uploadedCount = (screen.designSrc ? 1 : 0) + (screen.devSrc ? 1 : 0);

                    const scoreStyle = score >= 90
                      ? { box: 'bg-emerald-50 border-emerald-200 hover:bg-emerald-100/80 text-emerald-800', pct: 'text-emerald-700', sub: 'text-emerald-600' }
                      : score >= 75
                        ? { box: 'bg-amber-50 border-amber-200 hover:bg-amber-100/80 text-amber-800', pct: 'text-amber-700', sub: 'text-amber-600' }
                        : { box: 'bg-red-50 border-red-200 hover:bg-red-100/80 text-red-800', pct: 'text-red-700', sub: 'text-red-600' };

                    return (
                      <div key={screen.id} className={`bg-white ${density.cardPad} rounded-xl border transition-all shadow-sm ${isSelectedResult ? 'border-indigo-300 ring-1 ring-indigo-100' : 'border-slate-200'}`}>
                        {/* Cabecera limpia de la fila */}
                        <div className={`flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 ${density.headerMb}`}>
                          <div className="flex items-center space-x-2 flex-1 min-w-[160px]">
                            <span className={`${count >= 4 ? 'w-5 h-5 text-[10px]' : 'w-6 h-6 text-xs'} rounded-md bg-indigo-600 text-white font-black flex items-center justify-center flex-shrink-0`}>
                              {idx + 1}
                            </span>
                            <input
                              type="text"
                              value={screen.name}
                              onChange={(e) => updateScreenField(screen.id, { name: e.target.value })}
                              className={`font-bold text-slate-800 bg-transparent border-b border-transparent hover:border-slate-300 focus:border-indigo-500 outline-none px-1 ${density.titleSize}`}
                            />
                          </div>
                          {screens.length > 1 && (
                            <button
                              onClick={() => removeScreen(screen.id)}
                              disabled={isProcessing}
                              className="text-xs font-semibold text-red-500 hover:text-red-700 hover:bg-red-50 px-2 py-1 rounded-md flex items-center space-x-1 transition-colors"
                              title="Quitar pantalla"
                            >
                              <Trash2 size={13} />
                              {count <= 3 && <span>Quitar</span>}
                            </button>
                          )}
                        </div>

                        {/* Arquitectura Izquierda -> Derecha: [Figma | Desarrollo] -> [Resultado QA] */}
                        <div className={`flex flex-col md:flex-row items-stretch ${isCompact ? 'gap-2.5' : 'gap-4'}`}>
                          {/* Bloque de Entradas: siempre lado a lado Figma (izq) | Dev (der) */}
                          <div className={`flex-1 min-w-0 grid ${isCompact ? 'grid-cols-2 gap-2.5' : 'grid-cols-1 md:grid-cols-2 gap-4'}`}>
                            {/* 1. Diseño (Figma) */}
                            <div
                              className={`${isCompact ? 'p-1.5' : 'p-4'} rounded-xl border-2 border-dashed transition-all ${
                                draggingTarget?.screenId === screen.id && draggingTarget?.type === 'design'
                                  ? 'border-indigo-500 bg-indigo-50'
                                  : 'border-slate-200 hover:border-indigo-400 bg-slate-50/50'
                              }`}
                              onDragOver={(e) => { e.preventDefault(); setDraggingTarget({ screenId: screen.id, type: 'design' }); }}
                              onDragLeave={() => setDraggingTarget(null)}
                              onDrop={(e) => { e.preventDefault(); setDraggingTarget(null); processDesignFile(screen.id, e.dataTransfer.files?.[0]); }}
                            >
                              {!isCompact && (
                                <div className="flex justify-between items-center mb-3">
                                  <h3 className="text-sm font-bold text-slate-700 flex items-center">
                                    <Layers className="mr-2 text-indigo-600" size={16} /> 1. Diseño Original (Figma)
                                  </h3>
                                  {screen.designSrc && !screen.designLoading && (
                                    <span className="inline-flex items-center space-x-1 text-xs font-bold text-emerald-600">
                                      <CheckCircle2 size={16} /> <span>OK</span>
                                    </span>
                                  )}
                                </div>
                              )}

                              {screen.designLoading ? (
                                <div className={`flex ${isCompact ? 'flex-row items-center px-3 space-x-3' : 'flex-col items-center justify-center'} ${density.slotH} bg-white rounded-lg border border-indigo-200`}>
                                  <RefreshCw className="animate-spin text-indigo-600 flex-shrink-0" size={isCompact ? 16 : 24} />
                                  <div className={`${isCompact ? 'flex-1 min-w-0' : 'w-2/3 mt-2 text-center'}`}>
                                    <div className="text-xs font-semibold text-indigo-700 truncate">Cargando diseño... {screen.designProgress}%</div>
                                    <div className="w-full bg-slate-200 rounded-full h-1.5 mt-1 overflow-hidden">
                                      <div className="bg-indigo-600 h-1.5 transition-all duration-200" style={{ width: `${screen.designProgress}%` }} />
                                    </div>
                                  </div>
                                </div>
                              ) : !screen.designSrc ? (
                                <label className={`flex ${isCompact ? 'flex-row items-center justify-start px-3 space-x-2.5' : 'flex-col items-center justify-center'} ${density.slotH} border border-slate-200 bg-white rounded-lg cursor-pointer hover:bg-slate-50 transition-colors focus-within:ring-2 focus-within:ring-indigo-600`}>
                                  <Upload className={`${isCompact ? 'w-4 h-4 flex-shrink-0' : 'w-8 h-8 mb-2'} text-indigo-400`} />
                                  <div className={isCompact ? 'min-w-0' : 'text-center'}>
                                    <p className="text-xs text-slate-600 truncate">
                                      <span className="font-semibold text-indigo-600">{isCompact ? 'Figma' : 'Haz clic para subir'}</span>
                                      {!isCompact ? ' o arrastra' : ' • Subir o arrastrar'}
                                    </p>
                                    {!isCompact && <p className="text-[11px] text-slate-400 mt-1">PNG, JPG (Exportación Figma)</p>}
                                  </div>
                                  <input type="file" className="sr-only" accept="image/*" onChange={(e) => processDesignFile(screen.id, e.target.files?.[0])} />
                                </label>
                              ) : isCompact ? (
                                <div className={`relative flex items-center space-x-3 px-2 ${density.slotH} rounded-lg border border-slate-200 bg-white group`}>
                                  <div className={`${density.thumbBox} rounded-md overflow-hidden border border-slate-200 bg-slate-100 flex-shrink-0`}>
                                    <img src={screen.designSrc} alt="Design" className="w-full h-full object-contain" />
                                  </div>
                                  <div className="flex-1 min-w-0">
                                    <div className="flex items-center space-x-1.5">
                                      <span className="text-[11px] font-bold text-slate-700 uppercase">Figma</span>
                                      <span className="inline-flex items-center space-x-0.5 text-[10px] font-bold px-1.5 py-0.5 rounded bg-emerald-100 text-emerald-700">
                                        <Check size={10} /> <span>OK</span>
                                      </span>
                                    </div>
                                    <p className="text-[11px] text-slate-400 truncate">{screen.designFileName || 'Imagen cargada'}</p>
                                  </div>
                                  <button
                                    onClick={() => updateScreenField(screen.id, { designSrc: null, designFileName: '', analyzed: false, diffSrc: null })}
                                    className="p-1 text-slate-400 hover:text-red-500 hover:bg-red-50 rounded transition-colors flex-shrink-0"
                                    title="Quitar imagen"
                                  >
                                    <X size={14} />
                                  </button>
                                </div>
                              ) : (
                                <div className={`relative ${density.slotH} rounded-lg overflow-hidden border border-slate-200 group bg-slate-100`}>
                                  <img src={screen.designSrc} alt="Design" className="w-full h-full object-contain" />
                                  <button
                                    onClick={() => updateScreenField(screen.id, { designSrc: null, designFileName: '', analyzed: false, diffSrc: null })}
                                    className="absolute top-2 right-2 bg-slate-900/70 text-white p-1.5 rounded-md hover:bg-red-500 transition-colors opacity-0 group-hover:opacity-100"
                                  >
                                    <X size={14} />
                                  </button>
                                </div>
                              )}
                            </div>

                            {/* 2. Implementación (Desarrollo) */}
                            <div
                              className={`${isCompact ? 'p-1.5' : 'p-4'} rounded-xl border-2 border-dashed transition-all ${
                                draggingTarget?.screenId === screen.id && draggingTarget?.type === 'dev'
                                  ? 'border-indigo-500 bg-indigo-50'
                                  : 'border-slate-200 hover:border-indigo-400 bg-slate-50/50'
                              }`}
                              onDragOver={(e) => { e.preventDefault(); setDraggingTarget({ screenId: screen.id, type: 'dev' }); }}
                              onDragLeave={() => setDraggingTarget(null)}
                              onDrop={(e) => { e.preventDefault(); setDraggingTarget(null); processDevFile(screen.id, e.dataTransfer.files?.[0]); }}
                            >
                              {!isCompact && (
                                <div className="flex justify-between items-center mb-3">
                                  <h3 className="text-sm font-bold text-slate-700 flex items-center">
                                    <FileVideo className="mr-2 text-indigo-600" size={16} /> 2. Implementación (Desarrollo)
                                  </h3>
                                  {screen.devSrc && !screen.devLoading && (
                                    <span className="inline-flex items-center space-x-1 text-xs font-bold text-emerald-600">
                                      <CheckCircle2 size={16} /> <span>OK</span>
                                    </span>
                                  )}
                                </div>
                              )}

                              {screen.devLoading ? (
                                <div className={`flex ${isCompact ? 'flex-row items-center px-3 space-x-3' : 'flex-col items-center justify-center'} ${density.slotH} bg-white rounded-lg border border-indigo-200`}>
                                  <RefreshCw className="animate-spin text-indigo-600 flex-shrink-0" size={isCompact ? 16 : 24} />
                                  <div className={`${isCompact ? 'flex-1 min-w-0' : 'w-2/3 mt-2 text-center'}`}>
                                    <div className="text-xs font-semibold text-indigo-700 truncate">Procesando desarrollo... {screen.devProgress}%</div>
                                    <div className="w-full bg-slate-200 rounded-full h-1.5 mt-1 overflow-hidden">
                                      <div className="bg-indigo-600 h-1.5 transition-all duration-200" style={{ width: `${screen.devProgress}%` }} />
                                    </div>
                                  </div>
                                </div>
                              ) : !screen.devSrc ? (
                                <label className={`flex ${isCompact ? 'flex-row items-center justify-start px-3 space-x-2.5' : 'flex-col items-center justify-center'} ${density.slotH} border border-slate-200 bg-white rounded-lg cursor-pointer hover:bg-slate-50 transition-colors focus-within:ring-2 focus-within:ring-indigo-600`}>
                                  <FileVideo className={`${isCompact ? 'w-4 h-4 flex-shrink-0' : 'w-8 h-8 mb-2'} text-indigo-400`} />
                                  <div className={isCompact ? 'min-w-0' : 'text-center'}>
                                    <p className="text-xs text-slate-600 truncate">
                                      <span className="font-semibold text-indigo-600">{isCompact ? 'Desarrollo' : 'Sube captura o VIDEO'}</span>
                                      {isCompact && ' • Imagen o video'}
                                    </p>
                                    {!isCompact && <p className="text-[11px] text-slate-400 mt-1">Extraeremos fotograma si es video</p>}
                                  </div>
                                  <input type="file" className="sr-only" accept="image/*,video/*" onChange={(e) => processDevFile(screen.id, e.target.files?.[0])} />
                                </label>
                              ) : isCompact ? (
                                <div className={`relative flex items-center space-x-3 px-2 ${density.slotH} rounded-lg border border-slate-200 bg-white group`}>
                                  <div className={`${density.thumbBox} rounded-md overflow-hidden border border-slate-200 bg-slate-100 flex-shrink-0`}>
                                    <img src={screen.devSrc} alt="Development" className="w-full h-full object-contain" />
                                  </div>
                                  <div className="flex-1 min-w-0">
                                    <div className="flex items-center space-x-1.5">
                                      <span className="text-[11px] font-bold text-slate-700 uppercase">Dev</span>
                                      <span className="inline-flex items-center space-x-0.5 text-[10px] font-bold px-1.5 py-0.5 rounded bg-emerald-100 text-emerald-700">
                                        <Check size={10} /> <span>OK</span>
                                      </span>
                                    </div>
                                    <p className="text-[11px] text-slate-400 truncate">{screen.devFileName || 'Captura cargada'}</p>
                                  </div>
                                  <button
                                    onClick={() => updateScreenField(screen.id, { devSrc: null, devFileName: '', analyzed: false, diffSrc: null })}
                                    className="p-1 text-slate-400 hover:text-red-500 hover:bg-red-50 rounded transition-colors flex-shrink-0"
                                    title="Quitar imagen"
                                  >
                                    <X size={14} />
                                  </button>
                                </div>
                              ) : (
                                <div className={`relative ${density.slotH} rounded-lg overflow-hidden border border-slate-200 group bg-slate-100`}>
                                  <img src={screen.devSrc} alt="Development" className="w-full h-full object-contain" />
                                  <button
                                    onClick={() => updateScreenField(screen.id, { devSrc: null, devFileName: '', analyzed: false, diffSrc: null })}
                                    className="absolute top-2 right-2 bg-slate-900/70 text-white p-1.5 rounded-md hover:bg-red-500 transition-colors opacity-0 group-hover:opacity-100"
                                  >
                                    <X size={14} />
                                  </button>
                                </div>
                              )}
                            </div>
                          </div>

                          {/* 3. Columna dedicada de Resultado Comparativo (Figma vs Dev) */}
                          <div className="md:w-44 flex-shrink-0 flex flex-col justify-center">
                            {screen.isAnalyzing ? (
                              <div className="h-full min-h-[54px] px-3 py-2 rounded-xl border border-indigo-200 bg-indigo-50/70 flex flex-col items-center justify-center text-center">
                                <div className="flex items-center space-x-1.5 text-indigo-700 text-xs font-bold mb-1.5">
                                  <RefreshCw className="animate-spin" size={13} />
                                  <span>Analizando {screen.analyzeProgress}%</span>
                                </div>
                                <div className="w-full bg-indigo-200/70 rounded-full h-1.5 overflow-hidden">
                                  <div className="bg-indigo-600 h-1.5 transition-all duration-300" style={{ width: `${screen.analyzeProgress}%` }} />
                                </div>
                              </div>
                            ) : screen.analyzed ? (
                              <button
                                type="button"
                                onClick={() => {
                                  if (analyzedIdx !== -1) {
                                    setActiveScreenIndex(analyzedIdx);
                                    resultsRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
                                  }
                                }}
                                title="Ver detalle del reporte de esta pantalla"
                                className={`h-full min-h-[54px] w-full px-3 py-2 rounded-xl border transition-all flex ${isCompact && count >= 4 ? 'flex-row items-center justify-between' : 'flex-col items-center justify-center'} text-center cursor-pointer ${scoreStyle.box} ${isSelectedResult ? 'ring-2 ring-indigo-500 ring-offset-1 shadow-sm' : ''}`}
                              >
                                <div className="flex flex-col items-center">
                                  {(!isCompact || count <= 3) && (
                                    <span className="text-[10px] font-bold uppercase tracking-wider opacity-75">Resultado QA</span>
                                  )}
                                  <span className={`${isCompact && count >= 4 ? 'text-base' : 'text-xl'} font-black leading-tight ${scoreStyle.pct}`}>
                                    {score}% coincide
                                  </span>
                                </div>
                                <span className={`text-[11px] font-semibold ${scoreStyle.sub}`}>
                                  {findingsCount === 0 ? (screen.aiReport?.startsWith('Sin diferencias') ? 'Sin defectos' : 'Sin análisis de IA') : `${findingsCount} ${findingsCount === 1 ? 'defecto' : 'defectos'}`}
                                </span>
                              </button>
                            ) : screen.designSrc && screen.devSrc ? (
                              <div className="h-full min-h-[54px] px-3 py-2 rounded-xl border border-indigo-200 bg-indigo-50/40 flex flex-col items-center justify-center text-center">
                                <span className="text-[10px] font-bold uppercase tracking-wider text-indigo-500">Comparación</span>
                                <span className="text-xs font-bold text-indigo-700 mt-0.5">Lista para QA</span>
                              </div>
                            ) : (
                              <div className="h-full min-h-[54px] px-3 py-2 rounded-xl border border-dashed border-slate-200 bg-slate-50/70 flex flex-col items-center justify-center text-center">
                                <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400">Resultado</span>
                                <span className="text-xs font-medium text-slate-400 mt-0.5">{uploadedCount}/2 cargadas</span>
                              </div>
                            )}
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>
              );
            })()}

            {/* Action Button: solo visible mientras hay pantallas pendientes por analizar o en proceso */}
            {(pendingScreens.length > 0 || isProcessing) && (
              <div className="flex flex-col items-center print:hidden mb-8 space-y-2">
                <button
                  onClick={runAnalysis}
                  disabled={pendingScreens.length === 0 || isProcessing}
                  className={`flex items-center space-x-3 px-8 py-4 rounded-xl font-bold text-lg transition-all shadow-lg ${(pendingScreens.length === 0 || isProcessing) ? 'bg-slate-200 text-slate-400 cursor-not-allowed shadow-none' : 'bg-indigo-600 hover:bg-indigo-700 text-white hover:shadow-indigo-500/30'}`}
                >
                  {isProcessing ? (
                    <>
                      <RefreshCw className="animate-spin" size={24} />
                      <span>{statusText}</span>
                    </>
                  ) : (
                    <>
                      <Play size={24} fill="currentColor" />
                      <span>
                        {hasResults
                          ? `Analizar ${pendingScreens.length} ${pendingScreens.length === 1 ? 'pantalla pendiente' : 'pantallas pendientes'}`
                          : pendingScreens.length > 1
                            ? `Ejecutar Análisis QA (${pendingScreens.length} pantallas)`
                            : 'Ejecutar análisis'}
                      </span>
                    </>
                  )}
                </button>
                {batchProgress && (
                  <div className="w-full max-w-md bg-slate-200 rounded-full h-2 overflow-hidden">
                    <div
                      className="bg-indigo-600 h-2 transition-all duration-300"
                      style={{ width: `${Math.max(10, (batchProgress.current / batchProgress.total) * 100)}%` }}
                    />
                  </div>
                )}
              </div>
            )}
              </>
            )}
          </>
        )}

        {/* Results Section */}
        {hasResults && appView === 'main' && activeScreen && (
          <div ref={resultsRef} className="space-y-4">
            {/* Selector de Pantallas cuando hay múltiples imágenes analizadas */}
            {analyzedScreens.length > 1 && (
              <div className="bg-white p-4 rounded-xl border border-slate-200 shadow-sm space-y-3 print:hidden">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="text-sm font-bold text-slate-800">
                    Resumen del Flujo ({analyzedScreens.length} pantallas)
                  </div>
                  <div className="flex items-center gap-3 text-xs font-bold">
                    <span className="px-2.5 py-1 rounded-full bg-indigo-50 text-indigo-700 border border-indigo-200">
                      Promedio Global: {Math.round(globalAvgScore)}%
                    </span>
                    <span className="px-2.5 py-1 rounded-full bg-red-50 text-red-700 border border-red-200">
                      {globalTotalFindings} Defectos Totales
                    </span>
                  </div>
                </div>
                <div className="flex flex-wrap gap-2">
                  {analyzedScreens.map((sc, i) => (
                    <button
                      key={sc.id}
                      onClick={() => setActiveScreenIndex(i)}
                      className={`px-3.5 py-2 rounded-lg text-sm font-semibold border transition-all flex items-center space-x-2 ${activeScreenIndex === i ? 'bg-indigo-600 text-white border-indigo-600 shadow-sm' : 'bg-slate-50 text-slate-700 border-slate-200 hover:bg-slate-100'}`}
                    >
                      <span>{sc.name}</span>
                      <span className={`text-xs px-1.5 py-0.5 rounded font-bold ${activeScreenIndex === i ? 'bg-white/20 text-white' : 'bg-white text-slate-700'}`}>
                        {Math.round(sc.matchScore)}%
                      </span>
                    </button>
                  ))}
                </div>
              </div>
            )}

            <div className="bg-white rounded-xl shadow-sm border border-slate-200 overflow-hidden print:border-none print:shadow-none">
              {/* Tab Headers */}
              <div role="tablist" className="flex border-b border-slate-200 bg-slate-50 print:hidden">
                <button
                  role="tab" aria-selected={activeTab === 'report'} onClick={() => setActiveTab('report')}
                  className={`flex-1 py-4 px-6 font-semibold flex items-center justify-center space-x-2 transition-colors ${activeTab === 'report' ? 'bg-white text-indigo-600 border-t-2 border-indigo-600' : 'text-slate-500 hover:text-slate-700'}`}
                >
                  <FileText size={18} />
                  <span>Reporte de IA</span>
                </button>
                <button
                  role="tab" aria-selected={activeTab === 'diff'} onClick={() => setActiveTab('diff')}
                  className={`flex-1 py-4 px-6 font-semibold flex items-center justify-center space-x-2 transition-colors ${activeTab === 'diff' ? 'bg-white text-indigo-600 border-t-2 border-indigo-600' : 'text-slate-500 hover:text-slate-700'}`}
                >
                  <Layers size={18} />
                  <span>Mapa de diferencias</span>
                </button>
                <button
                  role="tab" aria-selected={activeTab === 'slider'} onClick={() => setActiveTab('slider')}
                  className={`flex-1 py-4 px-6 font-semibold flex items-center justify-center space-x-2 transition-colors ${activeTab === 'slider' ? 'bg-white text-indigo-600 border-t-2 border-indigo-600' : 'text-slate-500 hover:text-slate-700'}`}
                >
                  <SplitSquareHorizontal size={18} />
                  <span>Comparar con deslizador</span>
                </button>
              </div>

              {/* Content Area */}
              <div className="p-6">
                {/* Score Card */}
                <div className="mb-8 flex items-center p-6 bg-white rounded-2xl border border-slate-200 shadow-sm print:hidden">
                  <div className="relative w-24 h-24 flex-shrink-0 flex items-center justify-center mr-6">
                    <svg className="w-full h-full transform -rotate-90">
                      <circle cx="48" cy="48" r="40" stroke="currentColor" strokeWidth="8" fill="transparent" className="text-slate-100" />
                      <circle
                        cx="48" cy="48" r="40"
                        stroke={activeScreen.matchScore > 95 ? '#10b981' : activeScreen.matchScore > 80 ? '#f59e0b' : '#ef4444'}
                        strokeWidth="8" fill="transparent"
                        strokeDasharray={251.2}
                        strokeDashoffset={251.2 - ((activeScreen.matchScore || 0) / 100) * 251.2}
                        strokeLinecap="round"
                        className="transition-all duration-1000 ease-out"
                      />
                    </svg>
                    <span className="absolute text-2xl font-black" style={{ color: activeScreen.matchScore > 95 ? '#059669' : activeScreen.matchScore > 80 ? '#d97706' : '#dc2626' }}>
                      {Math.round(activeScreen.matchScore || 0)}%
                    </span>
                  </div>
                  <div>
                    <div className="text-xs font-bold uppercase tracking-wider text-indigo-600 mb-0.5">{activeScreen.name}</div>
                    <h3 className="text-xl font-bold text-slate-900 mb-1">
                      {activeScreen.matchScore > 95 ? '¡Excelente Implementación!' : activeScreen.matchScore > 80 ? 'Implementación Aceptable' : 'Requiere Mejoras Críticas'}
                    </h3>
                    <p className="text-slate-500 text-sm md:text-base leading-relaxed">
                      {activeScreen.zonas
                        ? `${activeScreen.zonas.total - activeScreen.zonas.difieren} de ${activeScreen.zonas.total} zonas con contenido coinciden con el diseño.`
                        : `El ${Math.round(activeScreen.matchScore || 0)}% de las zonas con contenido coincide con el diseño.`}
                      {activeScreen.alineacion && (activeScreen.alineacion.dx || activeScreen.alineacion.dy)
                        ? ` Alineamos el desarrollo automáticamente (${Math.abs(activeScreen.alineacion.dy)} px ${activeScreen.alineacion.dy > 0 ? 'hacia arriba' : 'hacia abajo'}${activeScreen.alineacion.dx ? `, ${Math.abs(activeScreen.alineacion.dx)} px ${activeScreen.alineacion.dx > 0 ? 'a la izquierda' : 'a la derecha'}` : ''}) para no penalizar un simple desfase.`
                        : ''}
                      {activeScreen.matchScore <= 95 && ' Revisa los hallazgos a continuación para cerrar las diferencias restantes.'}
                    </p>

                    {activeScreen.aiFindings && activeScreen.aiFindings.length > 0 && (
                      <div className="mt-4 flex flex-wrap gap-3">
                        <div className="bg-red-50 text-red-700 px-3 py-1.5 rounded-lg text-sm font-semibold border border-red-200 flex items-center shadow-sm">
                          <AlertCircle size={16} className="mr-1.5" /> {activeScreen.aiFindings.length} {activeScreen.aiFindings.length === 1 ? 'corrección' : 'correcciones'}
                        </div>
                        {['alta', 'media', 'baja'].map((sev) => {
                          const n = activeScreen.aiFindings.filter((f) => severidadDe(f) === sev).length;
                          return n ? (
                            <div key={sev} className={`px-3 py-1.5 rounded-lg text-sm font-semibold border flex items-center shadow-sm ${SEVERIDADES[sev].cls}`}>
                              {n} de prioridad {SEVERIDADES[sev].label.toLowerCase()}
                            </div>
                          ) : null;
                        })}
                      </div>
                    )}
                  </div>
                </div>

                {/* Tab 1: AI Report */}
                <div className={`${activeTab === 'report' ? 'block' : 'hidden'} print:block`}>
                  <div className="flex items-center justify-between mb-6">
                    <h2 className="text-2xl font-bold flex items-center text-slate-800 print:text-black">
                      <Activity className="mr-3 text-indigo-600" size={28} />
                      Correcciones para desarrollo — {activeScreen.name}
                    </h2>
                    {activeScreen.aiFindings && activeScreen.aiFindings.length > 0 && (
                      <button
                        onClick={() => {
                          const texto = ordenarHallazgos(activeScreen.aiFindings).map((f, i) => `${i + 1}. ${ticketDe(f, activeScreen.name)}`).join('\n\n');
                          navigator.clipboard.writeText(texto).then(() => showToast('Lista copiada: pégala en tu ticket o tablero.'));
                        }}
                        className="print:hidden flex items-center space-x-2 px-3 py-2 bg-white border border-slate-200 hover:bg-slate-50 text-slate-700 rounded-lg text-sm font-semibold transition-colors"
                      >
                        <ClipboardCopy size={16} />
                        <span>Copiar lista</span>
                      </button>
                    )}
                  </div>

                  {activeScreen.aiFindings && activeScreen.aiFindings.length > 0 ? (
                    <>
                      <div className="flex flex-wrap gap-2 mb-4 print:hidden" role="group" aria-label="Filtrar por tipo">
                        {[['todas', 'Todas', activeScreen.aiFindings.length], ...Object.keys(CATEGORIAS).map((k) => [k, CATEGORIAS[k].label, activeScreen.aiFindings.filter((f) => String(f.category || 'otro').toLowerCase() === k).length])]
                          .filter(([k, , n]) => k === 'todas' || n > 0)
                          .map(([k, etiqueta, n]) => (
                            <button
                              key={k}
                              onClick={() => setFiltroCategoria(k)}
                              aria-pressed={filtroCategoria === k}
                              className={`px-3 py-1.5 rounded-full text-xs font-bold border transition-colors ${filtroCategoria === k ? 'bg-indigo-600 text-white border-indigo-600' : 'bg-white text-slate-600 border-slate-200 hover:bg-slate-50'}`}
                            >
                              {etiqueta} ({n})
                            </button>
                          ))}
                      </div>
                      <div className="grid grid-cols-1 gap-4">
                        {hallazgos
                          .map((f, i) => ({ f, i }))
                          .filter(({ f }) => filtroCategoria === 'todas' || String(f.category || 'otro').toLowerCase() === filtroCategoria)
                          .map(({ f: finding, i: idx }) => {
                            const cat = metaCategoria(finding.category);
                            const Icon = cat.Icon;
                            const sev = SEVERIDADES[severidadDe(finding)];
                            return (
                              <div key={idx} id={`hallazgo-${idx}`} className={`p-5 rounded-xl border ${cat.card} shadow-sm flex flex-col space-y-4 ${hallazgoActivo === idx ? 'ring-2 ring-indigo-500' : ''}`}>
                                <div className="flex flex-wrap items-start justify-between gap-3">
                                  <div className="flex items-start space-x-3">
                                    <div className={`p-2 bg-white rounded-lg shadow-sm border border-black/5 ${cat.icon}`}>
                                      <Icon size={20} />
                                    </div>
                                    <div>
                                      <h4 className="font-bold text-lg text-slate-900 leading-snug"><span className="inline-flex items-center justify-center w-6 h-6 mr-2 rounded-full bg-slate-900 text-white text-xs align-middle">{idx + 1}</span>{finding.title}</h4>
                                      <div className="text-sm text-slate-600 mt-0.5">
                                        <span className="font-semibold">{cat.label}</span>
                                        {finding.element && <> · {finding.element}</>}
                                        {finding.location && <span className="text-slate-500"> — {finding.location}</span>}
                                      </div>
                                    </div>
                                  </div>
                                  <div className="flex items-center gap-2 print:hidden">
                                    <span className={`text-xs font-bold px-2.5 py-1 rounded-full border ${sev.cls}`}>Prioridad {sev.label.toLowerCase()}</span>
                                    {finding.region && (
                                      <button
                                        onClick={() => { setHallazgoActivo(idx); setActiveTab('diff'); setTimeout(() => document.getElementById('imagen-diferencias')?.scrollIntoView({ behavior: 'smooth', block: 'center' }), 60); }}
                                        className="text-xs font-semibold text-indigo-700 hover:bg-white px-2.5 py-1.5 rounded-lg transition-colors"
                                      >
                                        Ver en la imagen
                                      </button>
                                    )}
                                    <button
                                      onClick={() => navigator.clipboard.writeText(ticketDe(finding, activeScreen.name)).then(() => showToast('Copiado para ticket'))}
                                      className="p-2 text-slate-500 hover:text-indigo-700 hover:bg-white rounded-lg transition-colors"
                                      aria-label="Copiar para ticket"
                                      title="Copiar para ticket"
                                    >
                                      <ClipboardCopy size={16} />
                                    </button>
                                  </div>
                                </div>

                                {finding.diffPx && finding.diffPx !== '—' && (
                                  <div className="bg-white/80 border border-slate-300/50 rounded-lg px-4 py-2.5 text-sm font-semibold text-slate-900">
                                    Diferencia: <span className="font-mono">{finding.diffPx}</span>
                                  </div>
                                )}

                                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                                  <div className="bg-white/60 p-4 rounded-lg border border-slate-300/50">
                                    <span className="block text-xs font-bold uppercase tracking-wider text-slate-500 mb-1">Esperado (Figma)</span>
                                    <p className="text-sm font-medium text-slate-800">{finding.expected || 'N/A'}</p>
                                  </div>
                                  <div className="bg-white/60 p-4 rounded-lg border border-slate-300/50">
                                    <span className="block text-xs font-bold uppercase tracking-wider text-slate-500 mb-1">Actual (desarrollo)</span>
                                    <p className="text-sm font-medium text-slate-800">{finding.actual || 'N/A'}</p>
                                  </div>
                                </div>

                                {finding.explanation && (
                                  <p className="text-sm text-slate-700 leading-relaxed">{finding.explanation}</p>
                                )}

                                {finding.fix && (
                                  <div className="bg-slate-900 text-slate-50 p-4 rounded-lg font-mono text-sm shadow-inner relative overflow-hidden group">
                                    <span className="text-indigo-300 font-bold block mb-2 text-xs uppercase tracking-wider select-none">Corrección sugerida</span>
                                    <pre className="whitespace-pre-wrap font-mono text-emerald-400">{finding.fix}</pre>
                                    <button
                                      className="absolute top-2 right-2 bg-white/10 hover:bg-white/20 p-2 rounded opacity-0 group-hover:opacity-100 focus:opacity-100 transition-opacity text-xs font-sans text-white print:hidden"
                                      onClick={() => {
                                        navigator.clipboard.writeText(finding.fix);
                                        showToast('Código copiado');
                                      }}
                                    >
                                      Copiar
                                    </button>
                                  </div>
                                )}
                              </div>
                            );
                          })}
                      </div>
                    </>
                  ) : (
                    <div className="prose prose-indigo max-w-none print:text-black bg-white p-6 rounded-xl border border-slate-200 shadow-sm">
                      {activeScreen.aiReport ? (
                        <div dangerouslySetInnerHTML={{
                          __html: DOMPurify.sanitize(activeScreen.aiReport
                            .replace(/\*\*(.*?)\*\*/g, '<strong class="text-slate-900">$1</strong>')
                            .replace(/\n\n/g, '<br/><br/>')
                            .replace(/\* (.*?)\n/g, '<li class="ml-4 list-disc text-slate-700 mb-1">$1</li>'))
                        }} />
                      ) : (
                        <p className="text-slate-500 italic flex items-center"><RefreshCw className="animate-spin mr-2" size={18} /> Generando reporte analítico...</p>
                      )}
                    </div>
                  )}
                </div>

                {/* Tab 2: Diff Map */}
                <div className={`${activeTab === 'diff' ? 'block' : 'hidden'} print:block print:mt-12`}>
                  <div className="flex flex-col md:flex-row justify-between items-start md:items-center mb-4 space-y-4 md:space-y-0">
                    <h2 className="text-xl font-bold flex items-center text-slate-800 print:text-black">
                      <Layers className="mr-2 text-indigo-600" /> Mapa de diferencias — {activeScreen.name}
                    </h2>

                    <div className="flex bg-slate-100 p-1 rounded-lg border border-slate-200">
                      <button
                        onClick={() => setDiffViewMode('xray')}
                        className={`px-4 py-1.5 text-sm font-semibold rounded-md transition-colors ${diffViewMode === 'xray' ? 'bg-white text-indigo-600 shadow-sm' : 'text-slate-500 hover:text-slate-700'}`}
                      >
                        Superposición (rojo y cian)
                      </button>
                      <button
                        onClick={() => setDiffViewMode('blink')}
                        className={`px-4 py-1.5 text-sm font-semibold rounded-md transition-colors ${diffViewMode === 'blink' ? 'bg-white text-indigo-600 shadow-sm' : 'text-slate-500 hover:text-slate-700'}`}
                      >
                        Parpadeo
                      </button>
                    </div>
                  </div>

                  {activeScreen.diffSrc && !soloLectura && (
                    <div className="flex flex-wrap items-center gap-3 mb-4 text-sm print:hidden">
                      <label htmlFor="sensibilidad" className="font-semibold text-slate-700">Sensibilidad</label>
                      <span className="text-xs text-slate-500">Más estricta</span>
                      <input
                        id="sensibilidad"
                        type="range"
                        min="10"
                        max="80"
                        step="5"
                        value={tolerancia}
                        onChange={(e) => { const v = Number(e.target.value); setTolerancia(v); recalcularSensibilidad(activeScreen, v); }}
                        className="w-48 accent-indigo-600"
                        aria-valuetext={`Tolerancia de ${tolerancia}`}
                      />
                      <span className="text-xs text-slate-500">Más permisiva</span>
                    </div>
                  )}
                  {!activeScreen.diffSrc ? (
                    <div className="p-10 text-center text-slate-500 bg-slate-50 rounded-xl border border-slate-200">
                      Las imágenes visuales de esta sesión histórica no se almacenaron en la nube para ahorrar espacio, pero el Reporte de IA está completo.
                    </div>
                  ) : diffViewMode === 'xray' ? (
                    <>
                      <div className="flex flex-wrap items-center gap-4 mb-4 text-sm font-medium print:text-black">
                        <div className="flex items-center"><span className="w-4 h-4 bg-red-500 rounded-sm mr-2 shadow-sm"></span> Falta en Desarrollo (Solo en Figma)</div>
                        <div className="flex items-center"><span className="w-4 h-4 bg-cyan-400 rounded-sm mr-2 shadow-sm"></span> Sobra en Desarrollo (Solo en Dev)</div>
                        <div className="flex items-center"><span className="w-4 h-4 bg-slate-800 rounded-sm mr-2 shadow-sm"></span> Alineación Perfecta</div>
                      </div>

                      <div id="imagen-diferencias" className="bg-slate-100 p-6 rounded-lg border border-slate-200 w-full text-center flex justify-center">
                        <div className="relative inline-block max-w-[450px] mx-auto shadow-lg bg-white">
                          <img src={activeScreen.diffSrc} alt="Mapa de diferencias entre diseño y desarrollo" className="block w-full h-auto" />
                          {renderMarcas()}

                          {!hayRegiones && activeScreen.diffBox && (
                            <div
                              className="absolute border-4 border-yellow-400 bg-yellow-400/20 z-10 flex items-center justify-center cursor-help group transition-all duration-300 hover:bg-yellow-400/40"
                              style={{
                                left: `${activeScreen.diffBox.x}%`,
                                top: `${activeScreen.diffBox.y}%`,
                                width: `${activeScreen.diffBox.w}%`,
                                height: `${activeScreen.diffBox.h}%`,
                                minWidth: '40px',
                                minHeight: '40px'
                              }}
                            >
                              <div className="absolute flex justify-center -top-3 right-0 -mr-3">
                                <span className="flex h-6 w-6 relative">
                                  <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-yellow-400 opacity-75"></span>
                                  <span className="relative inline-flex rounded-full h-6 w-6 bg-yellow-500 items-center justify-center text-white text-xs font-bold">!</span>
                                </span>
                              </div>

                              <div className="absolute top-full mt-3 left-1/2 -translate-x-1/2 bg-slate-900 text-white p-4 rounded-xl shadow-xl text-sm w-72 hidden group-hover:block z-20 pointer-events-none after:content-[''] after:absolute after:bottom-full after:left-1/2 after:-translate-x-1/2 after:border-8 after:border-transparent after:border-b-slate-900">
                                <strong className="text-yellow-400 block mb-1 text-xs uppercase tracking-wider">🎯 Hallazgo Crítico IA</strong>
                                {activeScreen.observationMsg}
                              </div>
                            </div>
                          )}
                        </div>
                      </div>
                    </>
                  ) : (
                    <>
                      <p className="text-sm text-slate-500 mb-4">El modo parpadeo alterna rápidamente entre el Diseño y el Desarrollo. Es la mejor técnica para detectar cambios sutiles de layout o saltos (CLS).</p>
                      <div className="bg-slate-100 p-6 rounded-lg border border-slate-200 w-full text-center flex justify-center">
                        <div className="relative inline-block max-w-[450px] mx-auto shadow-lg bg-white overflow-hidden rounded-md border border-slate-300">
                          <img src={activeScreen.devProcessedSrc || activeScreen.devSrc} alt="Development" className="block w-full h-auto" />
                          <img src={activeScreen.designProcessedSrc || activeScreen.designSrc} alt="Design" className="absolute top-0 left-0 w-full h-auto animate-[blink_1s_infinite]" />
                          {renderMarcas()}
                        </div>
                      </div>
                    </>
                  )}
                </div>

                {/* Tab 3: Interactive Slider */}
                <div className={`${activeTab === 'slider' ? 'block' : 'hidden'} print:hidden`}>
                  <div className="flex justify-between items-center mb-4">
                    <h2 className="text-xl font-bold flex items-center text-slate-800">
                      <SplitSquareHorizontal className="mr-2 text-indigo-600" /> Comparación Interactiva — {activeScreen.name}
                    </h2>

                    <label className="flex items-center cursor-pointer bg-slate-100 px-3 py-2 rounded-full border border-slate-200 hover:bg-slate-200 transition-colors">
                      <div className="relative">
                        <input type="checkbox" className="sr-only" checked={showAnnotations} onChange={() => setShowAnnotations(!showAnnotations)} />
                        <div className={`block w-10 h-6 rounded-full transition-colors ${showAnnotations ? 'bg-indigo-600' : 'bg-slate-300'}`}></div>
                        <div className={`dot absolute left-1 top-1 bg-white w-4 h-4 rounded-full transition-transform ${showAnnotations ? 'transform translate-x-4' : ''}`}></div>
                      </div>
                      <div className="ml-3 text-sm font-semibold text-slate-700">Mostrar notas sobre la imagen</div>
                    </label>
                  </div>

                  {!(activeScreen.devProcessedSrc || activeScreen.devSrc) ? (
                    <div className="p-10 text-center text-slate-500 bg-slate-50 rounded-xl border border-slate-200">
                      Imágenes no disponibles para esta sesión histórica.
                    </div>
                  ) : (
                    <>
                      <p className="text-sm text-slate-500 mb-4">El desarrollo fue escalado y alineado para igualar el diseño original.</p>
                      <div
                        ref={sliderRef}
                        className="relative w-full max-w-[450px] mx-auto bg-slate-100 rounded-xl cursor-ew-resize overflow-hidden border border-slate-300 shadow-inner group select-none touch-none focus:outline-none focus-visible:ring-2 focus-visible:ring-indigo-600"
                        onMouseDown={handleSliderInteractionStart}
                        onTouchStart={handleSliderInteractionStart}
                        tabIndex={0}
                        role="slider"
                        aria-label="Comparar diseño y desarrollo"
                        aria-valuemin={0}
                        aria-valuemax={100}
                        aria-valuenow={Math.round(sliderPos)}
                        aria-valuetext={`${Math.round(sliderPos)}% diseño visible`}
                        onKeyDown={(e) => {
                          if (e.key === 'ArrowLeft') { e.preventDefault(); setSliderPos((v) => Math.max(0, v - 5)); }
                          if (e.key === 'ArrowRight') { e.preventDefault(); setSliderPos((v) => Math.min(100, v + 5)); }
                          if (e.key === 'Home') { e.preventDefault(); setSliderPos(0); }
                          if (e.key === 'End') { e.preventDefault(); setSliderPos(100); }
                        }}
                      >
                        <img src={activeScreen.devProcessedSrc || activeScreen.devSrc} alt="Development Aligned" className="block w-full h-auto pointer-events-none" />

                        <img
                          src={activeScreen.designProcessedSrc || activeScreen.designSrc}
                          alt="Design Aligned"
                          className="absolute top-0 left-0 block w-full h-auto pointer-events-none"
                          style={{ clipPath: `polygon(0 0, ${sliderPos}% 0, ${sliderPos}% 100%, 0 100%)` }}
                        />

                        {showAnnotations && (activeScreen.annotations || []).map((ann, i) => (
                          <div
                            key={i}
                            className="absolute left-1/2 -translate-x-1/2 bg-white/90 backdrop-blur-sm text-indigo-900 border border-indigo-200 shadow-xl px-3 py-2 rounded-lg text-xs font-bold z-30 pointer-events-none transition-opacity animate-in fade-in"
                            style={{ top: `${ann.y_percent}%`, width: 'max-content', maxWidth: '85%' }}
                          >
                            <span className="text-indigo-600 mr-1 text-sm leading-none">●</span> {ann.text}
                          </div>
                        ))}

                        {renderMarcas()}

                        <div
                          className="absolute top-0 bottom-0 w-[2px] bg-indigo-600 group-hover:bg-indigo-400 shadow-[0_0_15px_rgba(79,70,229,0.8)] pointer-events-none transition-colors"
                          style={{ left: `calc(${sliderPos}%)`, zIndex: 40 }}
                        >
                          <div className="absolute top-1/2 -translate-y-1/2 left-1/2 -translate-x-1/2 w-10 h-10 bg-white border-4 border-indigo-600 rounded-full flex items-center justify-center shadow-lg">
                            <SplitSquareHorizontal size={18} className="text-indigo-600" />
                          </div>
                        </div>

                        <div className="absolute top-4 left-4 bg-slate-900/70 backdrop-blur-md text-white px-3 py-1.5 rounded-lg text-sm font-bold pointer-events-none shadow-md border border-slate-700/50">
                          Figma
                        </div>
                        <div className="absolute top-4 right-4 bg-slate-900/70 backdrop-blur-md text-white px-3 py-1.5 rounded-lg text-sm font-bold pointer-events-none shadow-md border border-slate-700/50">
                          Desarrollo
                        </div>
                      </div>
                    </>
                  )}
                </div>
              </div>
            </div>
          </div>
        )}
      </main>

      {/* Print specific styles */}
      <style dangerouslySetInnerHTML={{ __html: `
        @keyframes blink {
          0%, 49% { opacity: 1; }
          50%, 100% { opacity: 0; }
        }
        @media print {
          body { background: white !important; }
          .prose { font-size: 12pt; }
          .print\\:hidden { display: none !important; }
          .print\\:block { display: block !important; }
          img { max-width: 100% !important; page-break-inside: avoid; }
          @page { margin: 1cm; }
        }
      ` }} />
    </div>
  );
}
