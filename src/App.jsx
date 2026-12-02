import React, { useState, useEffect, useRef } from 'react';
import {
  Upload, FileImage, FileVideo, Play, CheckCircle2, AlertCircle, Search, FileText, Download, Share2,
  Layers, SplitSquareHorizontal, Check, RefreshCw, X, Type, LayoutTemplate, Palette, MessageSquare,
  Activity, BarChart3, List, Calendar, PlusCircle, User, Users, LogOut, Trash2, Plus, ChevronDown
} from 'lucide-react';
import DOMPurify from 'dompurify';
import { initializeApp } from 'firebase/app';
import { getAuth, GoogleAuthProvider, signInWithPopup, signInWithRedirect, getRedirectResult, signOut, onAuthStateChanged } from 'firebase/auth';
import { getFirestore, doc, setDoc, getDoc, collection, serverTimestamp, getDocs } from 'firebase/firestore';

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
const db = null; // sin base de datos: las sesiones viven en memoria
const appId = 'qa-visual';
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

const MAX_SCREENS = 6;

const createEmptyScreen = (index) => ({
  id: Math.random().toString(36).substring(2, 9),
  name: `Pantalla ${index}`,
  designSrc: null,
  devSrc: null,
  designFileName: '',
  devFileName: '',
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

  // --- Estados de Sesión de Usuario ---
  const [currentProfile, setCurrentProfile] = useState(null); // { name, email }
  const [showUserModal, setShowUserModal] = useState(true);
  const [loginName, setLoginName] = useState('');
  const [loginEmail, setLoginEmail] = useState('');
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

  // Estados para Dashboard de Métricas y Filtro por Usuario
  const [appView, setAppView] = useState('main'); // 'main' | 'dashboard'
  const [dashFilter, setDashFilter] = useState('mine'); // 'mine' | 'team'
  const [allSessions, setAllSessions] = useState([]);
  const [dashLoading, setDashLoading] = useState(false);
  const [localHistory, setLocalHistory] = useState([]);

  const showToast = (msg) => {
    setShareMessage(msg);
    setTimeout(() => setShareMessage(''), 4500);
  };

  // Guardar sesión en historial en memoria
  const persistLocalSession = (sessionRecord) => {
    setLocalHistory((prev) => [sessionRecord, ...prev.filter((item) => item.id !== sessionRecord.id)].slice(0, 30));
  };

  // Iniciar o cambiar sesión de usuario
  const handleProfileSubmit = (e) => {
    e.preventDefault();
    const trimmedName = loginName.trim();
    const trimmedEmail = loginEmail.trim().toLowerCase();
    if (!trimmedName || !trimmedEmail) {
      setLoginError('Ingresa tu nombre y correo para guardar tus QA.');
      return;
    }
    setCurrentProfile({ name: trimmedName, email: trimmedEmail });
    setLoginError('');
    setShowUserModal(false);
    setDashFilter('mine');
    showToast(`Sesión iniciada como ${trimmedName}`);
  };

  const handleGuestContinue = () => {
    setCurrentProfile({ name: 'Invitado', email: 'invitado@local' });
    setLoginError('');
    setShowUserModal(false);
    setDashFilter('team');
  };

  // Cargar una sesión específica desde historial local o Firestore
  const loadSession = async (id) => {
    const localMatch = localHistory.find((s) => s.id === id);
    if (localMatch) {
      setFlowName(localMatch.flowName || '');
      if (localMatch.screens && localMatch.screens.length > 0) {
        setScreens(localMatch.screens);
      } else {
        // Compatibilidad con sesiones antiguas de una sola pantalla
        setScreens([{
          ...createEmptyScreen(1),
          name: localMatch.flowName || 'Pantalla 1',
          designSrc: localMatch.designSrc || null,
          devSrc: localMatch.devSrc || null,
          designProcessedSrc: localMatch.designProcessedSrc || null,
          devProcessedSrc: localMatch.devProcessedSrc || null,
          diffSrc: localMatch.diffSrc || null,
          matchScore: localMatch.matchScore || 0,
          aiReport: localMatch.aiReport || '',
          aiFindings: localMatch.aiFindings || [],
          analyzed: true
        }]);
      }
      setActiveScreenIndex(0);
      setSessionId(localMatch.id);
      setActiveTab('report');
      return;
    }

    if (!db || !user) return;
    try {
      const docSnap = await getDoc(doc(db, 'artifacts', appId, 'public', 'data', 'qa_sessions', id));
      if (docSnap.exists()) {
        const data = docSnap.data();
        setFlowName(data.flowName || '');
        if (data.screensSummary && data.screensSummary.length > 0) {
          setScreens(data.screensSummary.map((sc, idx) => ({ ...createEmptyScreen(idx + 1), ...sc, analyzed: true })));
        } else {
          setScreens([{
            ...createEmptyScreen(1),
            name: 'Pantalla 1',
            designSrc: data.designSrc || null,
            devSrc: data.devSrc || null,
            designProcessedSrc: data.designProcessedSrc || null,
            devProcessedSrc: data.devProcessedSrc || null,
            diffSrc: data.diffSrc || null,
            matchScore: data.matchScore || 0,
            aiReport: data.aiReport || '',
            aiFindings: data.aiFindings || [],
            analyzed: true
          }]);
        }
        setActiveScreenIndex(0);
        setSessionId(id);
        setActiveTab('report');
      }
    } catch (err) {
      console.error('Error loading session:', err);
    }
  };

  // Sesión de Google (compartida con Forma si ya entraste ahí)
  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, (u) => {
      setUser(u && !u.isAnonymous ? u : null);
      if (u && !u.isAnonymous && u.email) {
        setCurrentProfile({ name: u.displayName || u.email, email: u.email.toLowerCase() });
        setShowUserModal(false);
      }
    });
    return () => unsubscribe();
  }, []);

  // Al volver de Google (redirección en la misma pestaña, como en Forma) se completa el ingreso.
  useEffect(() => {
    getRedirectResult(auth).catch((err) => {
      console.error('Ingreso con Google:', err);
      setLoginError('No pudimos completar el ingreso con Google. Intenta de nuevo.');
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
    setCurrentProfile(null);
    setShowUserModal(true);
  };

  // Load session from URL if present
  useEffect(() => {
    const hash = window.location.hash.replace('#', '');
    if (hash && user && db) {
      loadSession(hash);
    }
  }, [user, db]);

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
      updateScreenField(screenId, { designProgress: 70 });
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

          // Ejecutar Pixel Diff y QA Semántico en paralelo para cada pantalla
          const [diffResult, aiResult] = await Promise.all([
            performPixelDiff(finalDesignSrc, finalDevSrc),
            runClaudeQA(finalDesignSrc, finalDevSrc)
          ]);

          updatedScreens[idx] = {
            ...current,
            designProcessedSrc: finalDesignSrc,
            devProcessedSrc: finalDevSrc,
            diffSrc: diffResult?.diffDataUrl || null,
            matchScore: diffResult?.matchPct || 0,
            diffBox: diffResult?.diffBox || null,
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
      const avgScore = completed.length > 0
        ? completed.reduce((acc, s) => acc + (s.matchScore || 0), 0) / completed.length
        : 0;
      const totalIssues = completed.reduce((acc, s) => acc + (s.aiFindings?.length || 0), 0);

      const newId = sessionId || Math.random().toString(36).substring(2, 10);
      const authorName = currentProfile?.name || 'Invitado';
      const authorEmail = currentProfile?.email || 'invitado@local';
      const sessionTitle = flowName.trim() || (completed.length > 1 ? `Flujo (${completed.length} pantallas)` : completed[0]?.name || 'Revisión QA');

      // Versión ligera para Firestore (evita exceder límite de 1MB en lotes grandes)
      const screensSummary = completed.map((s) => ({
        id: s.id,
        name: s.name,
        matchScore: s.matchScore,
        aiReport: s.aiReport,
        aiFindings: s.aiFindings,
        observationMsg: s.observationMsg,
        annotations: s.annotations
      }));

      const sessionRecord = {
        id: newId,
        flowName: sessionTitle,
        authorName,
        authorEmail,
        screenCount: completed.length,
        matchScore: avgScore,
        totalIssues,
        aiFindings: completed.flatMap((s) => s.aiFindings || []),
        screens: completed,
        screensSummary,
        createdAtMs: Date.now()
      };

      persistLocalSession(sessionRecord);
      setSessionId(newId);
      setActiveScreenIndex(0);

      // Guardar automáticamente en Firestore si está disponible
      if (user && db) {
        try {
          const sessionRef = doc(db, 'artifacts', appId, 'public', 'data', 'qa_sessions', newId);
          const firestorePayload = {
            userId: user.uid,
            id: newId,
            flowName: sessionTitle,
            authorName,
            authorEmail,
            screenCount: completed.length,
            matchScore: avgScore,
            totalIssues,
            aiFindings: sessionRecord.aiFindings,
            screensSummary,
            createdAtMs: sessionRecord.createdAtMs,
            createdAt: serverTimestamp()
          };

          // Si es 1 sola pantalla, incluimos también las imágenes comprimidas para compartir link
          if (completed.length === 1) {
            firestorePayload.designSrc = completed[0].designSrc;
            firestorePayload.devSrc = completed[0].devSrc;
            firestorePayload.designProcessedSrc = completed[0].designProcessedSrc;
            firestorePayload.devProcessedSrc = completed[0].devProcessedSrc;
            firestorePayload.diffSrc = completed[0].diffSrc;
            firestorePayload.aiReport = completed[0].aiReport;
          }

          await setDoc(sessionRef, firestorePayload);
        } catch (saveErr) {
          console.warn('No se pudo guardar automáticamente en Firestore:', saveErr);
        }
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

  const performPixelDiff = async (src1, src2) => {
    const img1 = await loadImage(src1);
    const img2 = await loadImage(src2);

    const width = img1.width;
    const height = img1.height;

    // Canvas for Figma
    const canvas1 = document.createElement('canvas');
    canvas1.width = width;
    canvas1.height = height;
    const ctx1 = canvas1.getContext('2d', { willReadFrequently: true });
    ctx1.fillStyle = '#ffffff';
    ctx1.fillRect(0, 0, width, height);
    ctx1.drawImage(img1, 0, 0);

    // Canvas for Dev
    const canvas2 = document.createElement('canvas');
    canvas2.width = width;
    canvas2.height = height;
    const ctx2 = canvas2.getContext('2d', { willReadFrequently: true });
    ctx2.fillStyle = '#ffffff';
    ctx2.fillRect(0, 0, width, height);
    ctx2.drawImage(img2, 0, 0);

    // Diff Canvas (Rayos X Anaglifo)
    const diffCanvas = document.createElement('canvas');
    diffCanvas.width = width;
    diffCanvas.height = height;
    const diffCtx = diffCanvas.getContext('2d');

    const imgData1 = ctx1.getImageData(0, 0, width, height);
    const imgData2 = ctx2.getImageData(0, 0, width, height);
    const diffData = diffCtx.createImageData(width, height);

    let diffPixels = 0;
    const totalPixels = width * height;

    // Grid logic to find the largest cluster of errors
    const gridSize = 60; // size of sectors to analyze
    const grid = {};
    let maxGridCount = 0;
    let maxGridKey = null;

    for (let y = 0; y < height; y++) {
      for (let x = 0; x < width; x++) {
        const i = (y * width + x) * 4;
        const r1 = imgData1.data[i], g1 = imgData1.data[i + 1], b1 = imgData1.data[i + 2];
        const r2 = imgData2.data[i], g2 = imgData2.data[i + 1], b2 = imgData2.data[i + 2];

        // Convertir a escala de grises (luminancia)
        const lum1 = 0.299 * r1 + 0.587 * g1 + 0.114 * b1;
        const lum2 = 0.299 * r2 + 0.587 * g2 + 0.114 * b2;

        // Mapeo Anaglifo:
        // Figma afecta canales Verde y Azul (Cyan)
        // Desarrollo afecta canal Rojo (Red)
        diffData.data[i] = lum2;     // R
        diffData.data[i + 1] = lum1; // G
        diffData.data[i + 2] = lum1; // B
        diffData.data[i + 3] = 255;  // Alpha

        // Tolerancia de 30 para ignorar anti-aliasing leve
        if (Math.abs(lum1 - lum2) > 30) {
          diffPixels++;

          // Map it to grid to find the most error-dense bounding box
          const gx = Math.floor(x / gridSize);
          const gy = Math.floor(y / gridSize);
          const key = `${gx},${gy}`;
          grid[key] = (grid[key] || 0) + 1;
          if (grid[key] > maxGridCount) {
            maxGridCount = grid[key];
            maxGridKey = { gx, gy };
          }
        }
      }
    }

    diffCtx.putImageData(diffData, 0, 0);
    const diffDataUrl = diffCanvas.toDataURL('image/jpeg', 0.8);
    const matchPct = ((totalPixels - diffPixels) / totalPixels) * 100;

    let computedDiffBox = null;
    if (maxGridKey && maxGridCount > 20) {
      computedDiffBox = {
        x: (maxGridKey.gx * gridSize / width) * 100,
        y: (maxGridKey.gy * gridSize / height) * 100,
        w: (gridSize * 1.5 / width) * 100,
        h: (gridSize * 1.5 / height) * 100
      };
    }

    return { matchPct, diffDataUrl, diffBox: computedDiffBox };
  };

  const runClaudeQA = async (finalDesignSrc, finalDevSrc) => {
    const vacio = (report) => ({ report, findings: [], observationMsg: '', annotations: [] });
    if (!user) return vacio('Inicia sesión con Google para usar el análisis de IA. El Pixel Diff funciona sin iniciar sesión.');
    try {
      const token = await user.getIdToken();
      const response = await fetch(`${FUNCIONES}/qaVisual`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'X-Forma-Token': token },
        body: JSON.stringify({ diseno: finalDesignSrc.split(',')[1], desarrollo: finalDevSrc.split(',')[1] })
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

  const saveAndShareSession = async () => {
    if (!sessionId) {
      showToast('Primero ejecuta un análisis para compartir.');
      return;
    }
    window.location.hash = sessionId;
    try {
      await navigator.clipboard.writeText(window.location.href);
      showToast('¡Link de la sesión copiado al portapapeles!');
    } catch (err) {
      showToast(`Sesión lista (#${sessionId}). Copia la URL del navegador.`);
    }
  };

  const loadDashboard = async () => {
    setAppView('dashboard');
    setDashLoading(true);
    try {
      const mergedMap = new Map();

      // 1. Sesiones en memoria
      localHistory.forEach((item) => {
        mergedMap.set(item.id, item);
      });

      // 2. Combinar con Firestore si está autenticado
      if (db && user) {
        try {
          const querySnapshot = await getDocs(collection(db, 'artifacts', appId, 'public', 'data', 'qa_sessions'));
          querySnapshot.forEach((docSnap) => {
            const data = docSnap.data();
            if (!mergedMap.has(docSnap.id)) {
              mergedMap.set(docSnap.id, {
                id: docSnap.id,
                ...data,
                createdAtMs: data.createdAt?.toMillis?.() || data.createdAtMs || 0
              });
            }
          });
        } catch (fbErr) {
          console.warn('Error leyendo Firestore, usando historial en memoria:', fbErr);
        }
      }

      const recent = Array.from(mergedMap.values());
      recent.sort((a, b) => (b.createdAtMs || 0) - (a.createdAtMs || 0));
      setAllSessions(recent);
    } catch (err) {
      console.error('Error loading dash', err);
    } finally {
      setDashLoading(false);
    }
  };

  // Filtrar métricas según "Mis QA" vs "Todo el equipo"
  const filteredSessions = dashFilter === 'mine' && currentProfile
    ? allSessions.filter((s) => s.authorEmail === currentProfile.email)
    : allSessions;

  const dashStats = {
    totalQAs: filteredSessions.length,
    avgScore: filteredSessions.length > 0
      ? (filteredSessions.reduce((acc, s) => acc + (s.matchScore || 0), 0) / filteredSessions.length).toFixed(1)
      : 0,
    totalIssues: filteredSessions.reduce((acc, s) => acc + (s.totalIssues ?? (s.aiFindings ? s.aiFindings.length : 0)), 0),
    recent: filteredSessions.slice(0, 25)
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

  // --- UI Components ---
  return (
    <div className="min-h-screen bg-slate-50 text-slate-900 font-sans">
      {/* Modal de Identificación de Usuario */}
      {showUserModal && (
        <div className="fixed inset-0 bg-slate-900/60 backdrop-blur-sm z-50 flex items-center justify-center p-4 print:hidden">
          <div className="bg-white rounded-2xl max-w-md w-full p-6 shadow-2xl border border-slate-200 animate-in fade-in zoom-in-95">
            <div className="flex items-center space-x-3 mb-4">
              <div className="bg-indigo-100 text-indigo-600 p-2.5 rounded-xl">
                <User size={24} />
              </div>
              <div>
                <h2 className="text-lg font-bold text-slate-900">Identifica tu Sesión</h2>
                <p className="text-xs text-slate-500">Tus análisis QA quedarán asociados a tu usuario</p>
              </div>
            </div>

            <button
              type="button"
              onClick={loginConGoogle}
              className="w-full mb-4 px-4 py-2.5 text-sm font-bold bg-white border border-slate-300 hover:bg-slate-50 text-slate-800 rounded-xl shadow-sm transition-colors"
            >
              Entrar con Google (necesario para el análisis de IA)
            </button>
            <form onSubmit={handleProfileSubmit} className="space-y-4">
              <div>
                <label className="block text-xs font-bold uppercase tracking-wider text-slate-600 mb-1">Nombre</label>
                <input
                  type="text"
                  value={loginName}
                  onChange={(e) => setLoginName(e.target.value)}
                  placeholder="Ej: Camila Rojas"
                  className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm focus:ring-2 focus:ring-indigo-500 focus:border-indigo-500 outline-none"
                />
              </div>
              <div>
                <label className="block text-xs font-bold uppercase tracking-wider text-slate-600 mb-1">Correo o Usuario</label>
                <input
                  type="email"
                  value={loginEmail}
                  onChange={(e) => setLoginEmail(e.target.value)}
                  placeholder="Ej: camila@empresa.cl"
                  className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm focus:ring-2 focus:ring-indigo-500 focus:border-indigo-500 outline-none"
                />
              </div>

              {loginError && (
                <p className="text-xs text-red-600 font-medium">{loginError}</p>
              )}

              <div className="flex items-center justify-between pt-2 gap-3">
                <button
                  type="button"
                  onClick={handleGuestContinue}
                  className="px-4 py-2.5 text-sm font-medium text-slate-600 hover:bg-slate-100 rounded-xl transition-colors"
                >
                  Entrar como Invitado
                </button>
                <button
                  type="submit"
                  className="px-5 py-2.5 text-sm font-bold bg-indigo-600 hover:bg-indigo-700 text-white rounded-xl shadow-sm transition-colors"
                >
                  Comenzar
                </button>
              </div>
            </form>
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
          {/* Perfil de Usuario Activo: con sesión abre un menú; sin sesión abre el ingreso */}
          <div className="relative">
            <button
              onClick={() => {
                if (user) { setShowUserMenu((v) => !v); return; }
                setLoginName(currentProfile?.name === 'Invitado' ? '' : (currentProfile?.name || ''));
                setLoginEmail(currentProfile?.email === 'invitado@local' ? '' : (currentProfile?.email || ''));
                setShowUserModal(true);
              }}
              aria-haspopup={user ? 'menu' : undefined}
              aria-expanded={user ? showUserMenu : undefined}
              className="flex items-center space-x-2 px-3 py-2 bg-indigo-50 hover:bg-indigo-100 text-indigo-700 border border-indigo-200 rounded-lg text-sm font-semibold transition-colors"
              title={user ? 'Tu cuenta' : 'Iniciar sesión'}
            >
              <User size={16} />
              <span className="max-w-[140px] truncate">{currentProfile ? currentProfile.name : 'Iniciar Sesión'}</span>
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

          <button
            onClick={() => appView === 'dashboard' ? setAppView('main') : loadDashboard()}
            className="flex items-center space-x-2 px-4 py-2 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-md font-medium transition-colors"
          >
            {appView === 'dashboard' ? <SplitSquareHorizontal size={18} /> : <BarChart3 size={18} />}
            <span>{appView === 'dashboard' ? 'Volver al Analizador' : 'Panel de Métricas'}</span>
          </button>

          {hasResults && appView === 'main' && (
            <>
              <button onClick={resetAll} className="flex items-center space-x-2 px-4 py-2 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-md font-medium transition-colors">
                <PlusCircle size={18} />
                <span>Nuevo Análisis</span>
              </button>
              <button onClick={downloadPDF} className="flex items-center space-x-2 px-4 py-2 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-md font-medium transition-colors">
                <Download size={18} />
                <span>Exportar PDF</span>
              </button>
              <button onClick={saveAndShareSession} className="flex items-center space-x-2 px-4 py-2 bg-indigo-600 hover:bg-indigo-700 text-white rounded-md font-medium transition-colors">
                <Share2 size={18} />
                <span>Compartir Link</span>
              </button>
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
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <h2 className="text-2xl font-bold text-slate-800 flex items-center">
                <BarChart3 className="mr-3 text-indigo-600" size={28} />
                Panel Histórico de Métricas
              </h2>

              {/* Filtro Mis QA / Todo el Equipo */}
              <div className="inline-flex bg-white p-1 rounded-xl border border-slate-200 shadow-sm">
                <button
                  onClick={() => setDashFilter('mine')}
                  className={`flex items-center space-x-1.5 px-4 py-2 rounded-lg text-sm font-semibold transition-colors ${dashFilter === 'mine' ? 'bg-indigo-600 text-white shadow-sm' : 'text-slate-600 hover:text-slate-900'}`}
                >
                  <User size={16} />
                  <span>Mis QA ({currentProfile?.name || 'Invitado'})</span>
                </button>
                <button
                  onClick={() => setDashFilter('team')}
                  className={`flex items-center space-x-1.5 px-4 py-2 rounded-lg text-sm font-semibold transition-colors ${dashFilter === 'team' ? 'bg-indigo-600 text-white shadow-sm' : 'text-slate-600 hover:text-slate-900'}`}
                >
                  <Users size={16} />
                  <span>Todo el equipo</span>
                </button>
              </div>
            </div>

            {dashLoading ? (
              <div className="flex justify-center items-center py-20 text-slate-500">
                <RefreshCw className="animate-spin mr-3" size={24} /> Recopilando métricas...
              </div>
            ) : (
              <>
                {/* KPIs Principales */}
                <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
                  <div className="bg-white p-6 rounded-2xl border border-slate-200 shadow-sm flex flex-col items-center justify-center text-center">
                    <div className="text-sm font-bold text-slate-500 uppercase tracking-wider mb-2">Total QA Realizados</div>
                    <div className="text-5xl font-black text-indigo-600">{dashStats.totalQAs}</div>
                  </div>
                  <div className="bg-white p-6 rounded-2xl border border-slate-200 shadow-sm flex flex-col items-center justify-center text-center">
                    <div className="text-sm font-bold text-slate-500 uppercase tracking-wider mb-2">Promedio de Exactitud</div>
                    <div className="text-5xl font-black" style={{ color: dashStats.avgScore > 90 ? '#059669' : dashStats.avgScore > 75 ? '#d97706' : '#dc2626' }}>
                      {dashStats.avgScore}%
                    </div>
                  </div>
                  <div className="bg-white p-6 rounded-2xl border border-slate-200 shadow-sm flex flex-col items-center justify-center text-center">
                    <div className="text-sm font-bold text-slate-500 uppercase tracking-wider mb-2">Defectos Totales Detectados</div>
                    <div className="text-5xl font-black text-red-500">{dashStats.totalIssues}</div>
                  </div>
                </div>

                {/* Lista de Sesiones Recientes */}
                <div className="bg-white rounded-2xl border border-slate-200 shadow-sm overflow-hidden mt-8">
                  <div className="px-6 py-4 border-b border-slate-200 bg-slate-50 flex justify-between items-center">
                    <h3 className="font-bold text-slate-800 flex items-center">
                      <List className="mr-2 text-indigo-600" size={20} />
                      {dashFilter === 'mine' ? `Revisiones de ${currentProfile?.name || 'Invitado'}` : 'Revisiones Recientes del Equipo'}
                    </h3>
                  </div>
                  <div className="divide-y divide-slate-100">
                    {dashStats.recent.map((session, i) => (
                      <div key={session.id || i} className="px-6 py-5 flex flex-col md:flex-row md:items-center justify-between hover:bg-slate-50 transition-colors gap-4">
                        <div className="flex items-center space-x-4">
                          <div className="w-14 h-14 bg-indigo-50 border border-indigo-100 rounded-xl flex flex-col items-center justify-center text-indigo-700 flex-shrink-0">
                            <span className="text-[10px] font-bold uppercase">QA ID</span>
                            <span className="text-sm font-black">{session.id.substring(0, 4)}</span>
                          </div>
                          <div>
                            <div className="font-bold text-slate-800 text-base flex flex-wrap items-center gap-2">
                              <span>{session.flowName || `Revisión #${dashStats.totalQAs - i}`}</span>
                              {session.screenCount > 1 && (
                                <span className="text-xs font-semibold px-2 py-0.5 rounded-full bg-indigo-100 text-indigo-700">
                                  {session.screenCount} pantallas
                                </span>
                              )}
                            </div>
                            <div className="text-sm text-slate-500 flex flex-wrap items-center gap-3 mt-1">
                              <span className="flex items-center">
                                <User size={13} className="mr-1 text-slate-400" /> {session.authorName || 'Anónimo'}
                              </span>
                              <span className="flex items-center">
                                <Calendar size={13} className="mr-1 text-slate-400" />
                                {session.createdAtMs ? new Date(session.createdAtMs).toLocaleString() : 'Fecha desconocida'}
                              </span>
                            </div>
                          </div>
                        </div>
                        <div className="flex flex-row items-center space-x-6">
                          <div className="text-right">
                            <div className="font-black text-lg" style={{ color: session.matchScore > 90 ? '#059669' : session.matchScore > 75 ? '#d97706' : '#dc2626' }}>
                              {Number(session.matchScore || 0).toFixed(1)}% Match
                            </div>
                            <div className="text-sm font-medium text-slate-500">
                              {session.totalIssues ?? (session.aiFindings || []).length} Defectos
                            </div>
                          </div>
                          <button
                            onClick={() => { setAppView('main'); loadSession(session.id); }}
                            className="px-4 py-2 bg-white border border-indigo-200 text-indigo-700 hover:bg-indigo-50 hover:border-indigo-300 rounded-lg text-sm font-bold transition-colors shadow-sm"
                          >
                            Ver Detalle
                          </button>
                        </div>
                      </div>
                    ))}
                    {dashStats.recent.length === 0 && (
                      <div className="p-12 text-center text-slate-500 text-base">
                        {dashFilter === 'mine'
                          ? `Aún no tienes reportes QA guardados bajo ${currentProfile?.name || 'tu usuario'}.`
                          : 'Aún no hay reportes QA guardados en la base de datos de este equipo.'}
                      </div>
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
                QA Visual · Forma Digital — {flowName || `Session ${sessionId || 'Local'}`}
              </h2>
              <p className="text-slate-500 mt-2">
                Usuario: {currentProfile?.name || 'Invitado'} • Generado el {new Date().toLocaleString()}
              </p>
            </div>

            {/* Barra de Nombre de Sesión / Flujo + Agregar Pantalla */}
            <div className="bg-white p-3.5 rounded-xl border border-slate-200 shadow-sm flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3 print:hidden">
              <div className="flex-1 flex items-center space-x-3">
                <span className="text-xs font-bold uppercase tracking-wider text-slate-500 whitespace-nowrap">Nombre del Flujo:</span>
                <input
                  type="text"
                  value={flowName}
                  onChange={(e) => setFlowName(e.target.value)}
                  placeholder="Ej: Flujo Cuenta Ahorro UF (Opcional)"
                  className="w-full px-3 py-1.5 text-sm bg-slate-50 border border-slate-200 rounded-lg focus:bg-white focus:ring-2 focus:ring-indigo-500 outline-none"
                />
              </div>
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
                                    <div className="text-xs font-semibold text-indigo-700 truncate">Cargando Figma... {screen.designProgress}%</div>
                                    <div className="w-full bg-slate-200 rounded-full h-1.5 mt-1 overflow-hidden">
                                      <div className="bg-indigo-600 h-1.5 transition-all duration-200" style={{ width: `${screen.designProgress}%` }} />
                                    </div>
                                  </div>
                                </div>
                              ) : !screen.designSrc ? (
                                <label className={`flex ${isCompact ? 'flex-row items-center justify-start px-3 space-x-2.5' : 'flex-col items-center justify-center'} ${density.slotH} border border-slate-200 bg-white rounded-lg cursor-pointer hover:bg-slate-50 transition-colors`}>
                                  <Upload className={`${isCompact ? 'w-4 h-4 flex-shrink-0' : 'w-8 h-8 mb-2'} text-indigo-400`} />
                                  <div className={isCompact ? 'min-w-0' : 'text-center'}>
                                    <p className="text-xs text-slate-600 truncate">
                                      <span className="font-semibold text-indigo-600">{isCompact ? 'Figma' : 'Haz clic para subir'}</span>
                                      {!isCompact ? ' o arrastra' : ' • Subir o arrastrar'}
                                    </p>
                                    {!isCompact && <p className="text-[11px] text-slate-400 mt-1">PNG, JPG (Exportación Figma)</p>}
                                  </div>
                                  <input type="file" className="hidden" accept="image/*" onChange={(e) => processDesignFile(screen.id, e.target.files?.[0])} />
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
                                    <div className="text-xs font-semibold text-indigo-700 truncate">Procesando Dev... {screen.devProgress}%</div>
                                    <div className="w-full bg-slate-200 rounded-full h-1.5 mt-1 overflow-hidden">
                                      <div className="bg-indigo-600 h-1.5 transition-all duration-200" style={{ width: `${screen.devProgress}%` }} />
                                    </div>
                                  </div>
                                </div>
                              ) : !screen.devSrc ? (
                                <label className={`flex ${isCompact ? 'flex-row items-center justify-start px-3 space-x-2.5' : 'flex-col items-center justify-center'} ${density.slotH} border border-slate-200 bg-white rounded-lg cursor-pointer hover:bg-slate-50 transition-colors`}>
                                  <FileVideo className={`${isCompact ? 'w-4 h-4 flex-shrink-0' : 'w-8 h-8 mb-2'} text-indigo-400`} />
                                  <div className={isCompact ? 'min-w-0' : 'text-center'}>
                                    <p className="text-xs text-slate-600 truncate">
                                      <span className="font-semibold text-indigo-600">{isCompact ? 'Desarrollo' : 'Sube captura o VIDEO'}</span>
                                      {isCompact && ' • Imagen o video'}
                                    </p>
                                    {!isCompact && <p className="text-[11px] text-slate-400 mt-1">Extraeremos fotograma si es video</p>}
                                  </div>
                                  <input type="file" className="hidden" accept="image/*,video/*" onChange={(e) => processDevFile(screen.id, e.target.files?.[0])} />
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
                                    {score}% Match
                                  </span>
                                </div>
                                <span className={`text-[11px] font-semibold ${scoreStyle.sub}`}>
                                  {findingsCount === 0 ? 'Sin defectos' : `${findingsCount} ${findingsCount === 1 ? 'defecto' : 'defectos'}`}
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
                            : 'Ejecutar Análisis QA Automático'}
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
              <div className="flex border-b border-slate-200 bg-slate-50 print:hidden">
                <button
                  onClick={() => setActiveTab('report')}
                  className={`flex-1 py-4 px-6 font-semibold flex items-center justify-center space-x-2 transition-colors ${activeTab === 'report' ? 'bg-white text-indigo-600 border-t-2 border-indigo-600' : 'text-slate-500 hover:text-slate-700'}`}
                >
                  <FileText size={18} />
                  <span>Reporte de IA</span>
                </button>
                <button
                  onClick={() => setActiveTab('diff')}
                  className={`flex-1 py-4 px-6 font-semibold flex items-center justify-center space-x-2 transition-colors ${activeTab === 'diff' ? 'bg-white text-indigo-600 border-t-2 border-indigo-600' : 'text-slate-500 hover:text-slate-700'}`}
                >
                  <Layers size={18} />
                  <span>Pixel Diff Map</span>
                </button>
                <button
                  onClick={() => setActiveTab('slider')}
                  className={`flex-1 py-4 px-6 font-semibold flex items-center justify-center space-x-2 transition-colors ${activeTab === 'slider' ? 'bg-white text-indigo-600 border-t-2 border-indigo-600' : 'text-slate-500 hover:text-slate-700'}`}
                >
                  <SplitSquareHorizontal size={18} />
                  <span>Comparación Lado a Lado</span>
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
                      El {Math.round(activeScreen.matchScore || 0)}% de los píxeles coinciden exactamente con el diseño original.
                      {activeScreen.matchScore <= 95 && ' Revisa los hallazgos semánticos a continuación para alinear los detalles restantes.'}
                    </p>

                    {activeScreen.aiFindings && activeScreen.aiFindings.length > 0 && (
                      <div className="mt-4 flex flex-wrap gap-3">
                        <div className="bg-red-50 text-red-700 px-3 py-1.5 rounded-lg text-sm font-semibold border border-red-200 flex items-center shadow-sm">
                          <AlertCircle size={16} className="mr-1.5" /> {activeScreen.aiFindings.length} Defectos Totales
                        </div>
                        <div className="bg-orange-50 text-orange-700 px-3 py-1.5 rounded-lg text-sm font-semibold border border-orange-200 flex items-center shadow-sm">
                          <LayoutTemplate size={16} className="mr-1.5" /> {activeScreen.aiFindings.filter(f => ['layout', 'typography'].includes(f.category?.toLowerCase())).length} Errores Estructurales (Críticos)
                        </div>
                        <div className="bg-indigo-50 text-indigo-700 px-3 py-1.5 rounded-lg text-sm font-semibold border border-indigo-200 flex items-center shadow-sm">
                          <Type size={16} className="mr-1.5" /> {activeScreen.aiFindings.filter(f => f.category?.toLowerCase() === 'typography').length} Errores Tipográficos
                        </div>
                      </div>
                    )}
                  </div>
                </div>

                {/* Tab 1: AI Report */}
                <div className={`${activeTab === 'report' ? 'block' : 'hidden'} print:block`}>
                  <div className="flex items-center justify-between mb-6">
                    <h2 className="text-2xl font-bold flex items-center text-slate-800 print:text-black">
                      <Activity className="mr-3 text-indigo-600" size={28} />
                      Análisis Semántico de UI/UX — {activeScreen.name}
                    </h2>
                  </div>

                  {activeScreen.aiFindings && activeScreen.aiFindings.length > 0 ? (
                    <div className="grid grid-cols-1 gap-4">
                      {activeScreen.aiFindings.map((finding, idx) => {
                        let Icon = AlertCircle;
                        let colorClass = 'bg-slate-50 border-slate-200 text-slate-800';
                        let iconColor = 'text-slate-500';

                        switch (finding.category?.toLowerCase()) {
                          case 'typography':
                            Icon = Type; colorClass = 'bg-blue-50 border-blue-200'; iconColor = 'text-blue-600'; break;
                          case 'layout':
                            Icon = LayoutTemplate; colorClass = 'bg-purple-50 border-purple-200'; iconColor = 'text-purple-600'; break;
                          case 'color':
                            Icon = Palette; colorClass = 'bg-pink-50 border-pink-200'; iconColor = 'text-pink-600'; break;
                          case 'content':
                            Icon = MessageSquare; colorClass = 'bg-orange-50 border-orange-200'; iconColor = 'text-orange-600'; break;
                          case 'assets':
                            Icon = FileImage; colorClass = 'bg-emerald-50 border-emerald-200'; iconColor = 'text-emerald-600'; break;
                          default:
                            Icon = AlertCircle; colorClass = 'bg-slate-50 border-slate-200'; iconColor = 'text-slate-500'; break;
                        }

                        return (
                          <div key={idx} className={`p-5 rounded-xl border ${colorClass} shadow-sm flex flex-col space-y-4 transition-all hover:shadow-md`}>
                            <div className="flex items-center space-x-3">
                              <div className={`p-2 bg-white rounded-lg shadow-sm border border-black/5 ${iconColor}`}>
                                <Icon size={20} />
                              </div>
                              <h4 className="font-bold text-lg text-slate-900">{finding.title}</h4>
                            </div>

                            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                              <div className="bg-white/60 p-4 rounded-lg border border-slate-300/50">
                                <span className="block text-xs font-bold uppercase tracking-wider text-slate-500 mb-1">🎯 Esperado (Figma)</span>
                                <p className="text-sm font-medium text-slate-800">{finding.expected || 'N/A'}</p>
                              </div>
                              <div className="bg-white/60 p-4 rounded-lg border border-slate-300/50">
                                <span className="block text-xs font-bold uppercase tracking-wider text-slate-500 mb-1">⚠️ Actual (Desarrollo)</span>
                                <p className="text-sm font-medium text-slate-800">{finding.actual || 'N/A'}</p>
                              </div>
                            </div>

                            <div className="bg-white/40 p-4 rounded-lg">
                              <span className="block text-xs font-bold uppercase tracking-wider text-slate-500 mb-1">📋 Análisis y Explicación</span>
                              <p className="text-sm text-slate-700 leading-relaxed">{finding.explanation}</p>
                            </div>

                            {finding.fix && (
                              <div className="bg-slate-900 text-slate-50 p-4 rounded-lg font-mono text-sm shadow-inner relative overflow-hidden group">
                                <span className="text-indigo-400 font-bold block mb-2 text-xs uppercase tracking-wider select-none">💡 Acción Correctiva Sugerida (CSS/Dev)</span>
                                <pre className="whitespace-pre-wrap font-mono text-emerald-400">{finding.fix}</pre>
                                <button
                                  className="absolute top-2 right-2 bg-white/10 hover:bg-white/20 p-2 rounded opacity-0 group-hover:opacity-100 transition-opacity text-xs font-sans text-white"
                                  onClick={() => {
                                    navigator.clipboard.writeText(finding.fix);
                                    showToast('Código CSS copiado');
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
                      <Layers className="mr-2 text-indigo-600" /> Inspector de Desviaciones — {activeScreen.name}
                    </h2>

                    <div className="flex bg-slate-100 p-1 rounded-lg border border-slate-200">
                      <button
                        onClick={() => setDiffViewMode('xray')}
                        className={`px-4 py-1.5 text-sm font-semibold rounded-md transition-colors ${diffViewMode === 'xray' ? 'bg-white text-indigo-600 shadow-sm' : 'text-slate-500 hover:text-slate-700'}`}
                      >
                        Rayos X (Anaglifo)
                      </button>
                      <button
                        onClick={() => setDiffViewMode('blink')}
                        className={`px-4 py-1.5 text-sm font-semibold rounded-md transition-colors ${diffViewMode === 'blink' ? 'bg-white text-indigo-600 shadow-sm' : 'text-slate-500 hover:text-slate-700'}`}
                      >
                        Modo Parpadeo (Blink)
                      </button>
                    </div>
                  </div>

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

                      <div className="bg-slate-100 p-6 rounded-lg border border-slate-200 w-full text-center flex justify-center">
                        <div className="relative inline-block max-w-[450px] mx-auto shadow-lg bg-white">
                          <img src={activeScreen.diffSrc} alt="Pixel Differences" className="block w-full h-auto" />

                          {activeScreen.diffBox && (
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
                      <div className="ml-3 text-sm font-semibold text-slate-700">Mostrar Análisis sobre Imagen</div>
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
                        className="relative w-full max-w-[450px] mx-auto bg-slate-100 rounded-xl cursor-ew-resize overflow-hidden border border-slate-300 shadow-inner group select-none touch-none"
                        onMouseDown={handleSliderInteractionStart}
                        onTouchStart={handleSliderInteractionStart}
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
