import React, { useState, useEffect, useRef, useMemo } from 'react';
import { Product, PackageItem, StockLogItem, ScanActionType } from '../types';
import {
  calculateCompleteSet,
  buildSharedBarcodeMap,
  normalizeBarcode,
} from '../lib/setCalculator';
import { soundEffects } from '../lib/sound';
import {
  startCameraStream,
  scanBarcodeFromImageFile,
  getCameraDevices,
  CameraStreamControl,
} from '../lib/barcodeScanner';
import {
  X,
  Camera,
  CameraOff,
  Barcode,
  ArrowDownCircle,
  ArrowUpCircle,
  Search,
  CheckCircle2,
  AlertTriangle,
  Volume2,
  VolumeX,
  Keyboard,
  PackageCheck,
  Upload,
  Plus,
  Edit3,
  Sliders,
  Link as LinkIcon,
  Zap,
  ZapOff,
  RefreshCw,
  Lock,
  Info,
  RotateCcw,
  ArrowLeftRight,
} from 'lucide-react';

interface QuickScanModalProps {
  isOpen: boolean;
  onClose: () => void;
  products: Product[];
  onScanAction: (
    product: Product,
    pkg: PackageItem,
    actionType: ScanActionType,
    source: 'BARCODE_CAMERA' | 'BARCODE_USB' | 'MANUAL',
    targetQty?: number
  ) => { updatedProduct: Product; logItem: StockLogItem | null };
  onReassignSharedScan?: (
    fromProductId: string,
    fromKoliId: string,
    revertToQty: number,
    toProductId: string,
    toKoliId: string,
    actionType: ScanActionType,
    source: 'BARCODE_CAMERA' | 'BARCODE_USB' | 'MANUAL',
    targetQty?: number
  ) => { updatedTargetProduct: Product; targetOldQty: number; targetNewQty: number } | null;
  onUndoScan?: (
    productId: string,
    koliId: string,
    restoreQty: number
  ) => { updatedProduct: Product; restoredQty: number } | null;
  onAssignBarcodeToPackage?: (
    productId: string,
    koliId: string,
    barcode: string
  ) => { updatedProduct: Product; updatedPkg: PackageItem } | null;
  onOpenAddProductWithBarcode?: (barcode: string) => void;
  onOpenEditProduct?: (product: Product) => void;
  onOpenStockAdjust?: (product: Product, pkg: PackageItem) => void;
}

interface LastScanResult {
  id: string;
  product: Product;
  pkg: PackageItem;
  actionType: ScanActionType;
  oldQty: number;
  newQty: number;
  completeSets: number;
  missingPackages: {
    koliIndex: number;
    koliName: string;
    missingCount: number;
  }[];
  timestamp: string;
  source: 'BARCODE_CAMERA' | 'BARCODE_USB' | 'MANUAL';
  targetQtyUsed?: number;
  wasUndone?: boolean;
}

interface SharedMatchItem {
  product: Product;
  pkg: PackageItem;
}

interface PendingSharedChoice {
  barcode: string;
  source: 'BARCODE_CAMERA' | 'BARCODE_USB' | 'MANUAL';
  matches: SharedMatchItem[];
  pickerMode: 'PICK' | 'REASSIGN';
  previousScan?: LastScanResult;
}

function getDefaultInputSource(): 'CAMERA' | 'USB_KEYBOARD' {
  if (typeof window === 'undefined') return 'USB_KEYBOARD';
  const isMobile =
    window.innerWidth < 768 ||
    (typeof window.matchMedia === 'function' && window.matchMedia('(pointer: coarse)').matches);
  return isMobile ? 'CAMERA' : 'USB_KEYBOARD';
}

export const QuickScanModal: React.FC<QuickScanModalProps> = ({
  isOpen,
  onClose,
  products,
  onScanAction,
  onReassignSharedScan,
  onUndoScan,
  onAssignBarcodeToPackage,
  onOpenAddProductWithBarcode,
  onOpenEditProduct,
}) => {
  const sharedBarcodeMap = useMemo(() => buildSharedBarcodeMap(products), [products]);
  const [scanMode, setScanMode] = useState<ScanActionType>('IN');
  const [inputSource, setInputSource] = useState<'CAMERA' | 'USB_KEYBOARD'>(getDefaultInputSource);
  const [manualBarcode, setManualBarcode] = useState<string>('');
  const [targetSetQty, setTargetSetQty] = useState<string>('');
  const [isCameraActive, setIsCameraActive] = useState<boolean>(false);
  const [cameraError, setCameraError] = useState<string | null>(null);
  const [isPermissionDenied, setIsPermissionDenied] = useState<boolean>(false);
  const [soundEnabled, setSoundEnabled] = useState<boolean>(true);
  const [availableCameras, setAvailableCameras] = useState<{ id: string; label: string }[]>([]);
  const [selectedCameraId, setSelectedCameraId] = useState<string>('');
  const [isFlashOn, setIsFlashOn] = useState<boolean>(false);

  // Scan results & overlays
  const [sessionScans, setSessionScans] = useState<LastScanResult[]>([]);
  const [lastScan, setLastScan] = useState<LastScanResult | null>(null);
  const [unmatchedBarcode, setUnmatchedBarcode] = useState<string | null>(null);
  const [notFoundAlert, setNotFoundAlert] = useState<string | null>(null);
  const [pendingSharedChoice, setPendingSharedChoice] = useState<PendingSharedChoice | null>(null);
  const [showResultOverlay, setShowResultOverlay] = useState<boolean>(false);

  // Inline Barcode Assignment Drawer state
  const [showAssignDrawer, setShowAssignDrawer] = useState<boolean>(false);
  const [selectedAssignProdId, setSelectedAssignProdId] = useState<string>('');
  const [selectedAssignKoliId, setSelectedAssignKoliId] = useState<string>('');

  // Inline custom stock adjust for last scanned item
  const [inlineQtyInput, setInlineQtyInput] = useState<string>('');
  const [scanWarning, setScanWarning] = useState<string | null>(null);

  const inputRef = useRef<HTMLInputElement>(null);
  const videoRef = useRef<HTMLVideoElement>(null);
  const streamControlRef = useRef<CameraStreamControl | null>(null);
  const cameraSessionIdRef = useRef<number>(0);

  // Refs to prevent stale closures inside continuous live camera callbacks
  const productsRef = useRef<Product[]>(products);
  const scanModeRef = useRef<ScanActionType>(scanMode);
  const targetSetQtyRef = useRef<string>(targetSetQty);
  const soundEnabledRef = useRef<boolean>(soundEnabled);
  const inputSourceRef = useRef<'CAMERA' | 'USB_KEYBOARD'>(inputSource);
  const unmatchedBarcodeRef = useRef<string | null>(unmatchedBarcode);
  const pendingSharedChoiceRef = useRef<PendingSharedChoice | null>(pendingSharedChoice);

  useEffect(() => {
    productsRef.current = products;
  }, [products]);
  useEffect(() => {
    scanModeRef.current = scanMode;
    setScanWarning(null);
  }, [scanMode]);
  useEffect(() => {
    targetSetQtyRef.current = targetSetQty;
  }, [targetSetQty]);
  useEffect(() => {
    soundEnabledRef.current = soundEnabled;
  }, [soundEnabled]);
  useEffect(() => {
    inputSourceRef.current = inputSource;
  }, [inputSource]);
  useEffect(() => {
    unmatchedBarcodeRef.current = unmatchedBarcode;
  }, [unmatchedBarcode]);
  useEffect(() => {
    pendingSharedChoiceRef.current = pendingSharedChoice;
  }, [pendingSharedChoice]);

  // Pick device-appropriate default source every time modal opens
  useEffect(() => {
    if (isOpen) {
      setInputSource(getDefaultInputSource());
      setCameraError(null);
      setIsPermissionDenied(false);
      setShowResultOverlay(false);
      setPendingSharedChoice(null);
      setScanWarning(null);
    }
  }, [isOpen]);

  // Auto focus USB/Keyboard input when USB mode is active
  useEffect(() => {
    if (isOpen && inputSource === 'USB_KEYBOARD') {
      const timer = setTimeout(() => {
        inputRef.current?.focus();
      }, 100);
      return () => clearTimeout(timer);
    }
  }, [isOpen, inputSource]);

  // Handle camera lifecycle when tab or modal state changes
  useEffect(() => {
    let isMounted = true;
    let timer: ReturnType<typeof setTimeout> | undefined;

    if (isOpen && inputSource === 'CAMERA') {
      timer = setTimeout(() => {
        if (isMounted) {
          startCamera(selectedCameraId || undefined);
        }
      }, 120);
    } else {
      stopCamera();
    }

    return () => {
      isMounted = false;
      if (timer) clearTimeout(timer);
      stopCamera();
    };
  }, [isOpen, inputSource]);

  const stopCamera = () => {
    cameraSessionIdRef.current += 1;
    if (streamControlRef.current) {
      try {
        streamControlRef.current.stop();
      } catch (e) {
        console.warn('Camera stream stop warning:', e);
      }
      streamControlRef.current = null;
    }
    setIsCameraActive(false);
    setIsFlashOn(false);
  };

  const startCamera = async (targetCameraId?: string) => {
    setCameraError(null);
    setIsPermissionDenied(false);
    stopCamera();
    const mySessionId = cameraSessionIdRef.current;

    if (!videoRef.current) {
      await new Promise((r) => setTimeout(r, 120));
      if (mySessionId !== cameraSessionIdRef.current) return;
      if (!videoRef.current) {
        console.warn('Video element ref not mounted yet.');
        return;
      }
    }

    if (typeof navigator !== 'undefined' && navigator.permissions && navigator.permissions.query) {
      try {
        const permissionStatus = await navigator.permissions.query({
          name: 'camera' as PermissionName,
        });
        if (mySessionId !== cameraSessionIdRef.current) return;
        if (permissionStatus.state === 'denied') {
          setIsPermissionDenied(true);
          setCameraError(
            'Kamera erişim izni engellenmiş. İzin ayarını açarak canlı taramayı başlatabilir veya fotoğraf çekebilirsiniz.'
          );
          setIsCameraActive(false);
          return;
        }
      } catch {
        // Permission query not supported in some browsers
      }
    }

    try {
      const devices = await getCameraDevices();
      if (mySessionId !== cameraSessionIdRef.current) return;
      if (devices && devices.length > 0) {
        setAvailableCameras(devices);
      }
    } catch (e) {
      console.warn('Initial camera enumeration warning:', e);
    }

    if (mySessionId !== cameraSessionIdRef.current || !videoRef.current) return;

    const activeSel = targetCameraId || selectedCameraId || 'environment';
    const cameraFacingMode = activeSel === 'user' ? 'user' : 'environment';
    const deviceId = activeSel !== 'environment' && activeSel !== 'user' ? activeSel : undefined;

    try {
      const control = await startCameraStream(
        videoRef.current,
        (scannedCode) => {
          if (mySessionId !== cameraSessionIdRef.current) return;
          // Pause repeating buzz/trigger while unmatched or shared-product choice overlay is open
          const normalizedScanned = scannedCode.toLowerCase().trim();
          if (
            unmatchedBarcodeRef.current &&
            unmatchedBarcodeRef.current.toLowerCase().trim() === normalizedScanned
          ) {
            return;
          }
          if (pendingSharedChoiceRef.current) {
            return;
          }
          if (typeof navigator !== 'undefined' && 'vibrate' in navigator) {
            try {
              navigator.vibrate(80);
            } catch {
              // ignore
            }
          }
          handleBarcodeScanned(scannedCode, 'BARCODE_CAMERA');
        },
        cameraFacingMode,
        deviceId
      );

      // If modal closed or camera switched while stream was initializing, stop it immediately
      if (mySessionId !== cameraSessionIdRef.current) {
        try {
          control.stop();
        } catch {
          // ignore
        }
        return;
      }

      streamControlRef.current = control;
      setIsCameraActive(true);
    } catch (err: unknown) {
      console.error('Camera stream start error:', err);
      const errMsg = err instanceof Error ? err.message : String(err);
      if (
        errMsg.toLowerCase().includes('permission') ||
        errMsg.toLowerCase().includes('notallowed') ||
        errMsg.toLowerCase().includes('denied')
      ) {
        setIsPermissionDenied(true);
        setCameraError(
          'Canlı kamera için tarayıcı izni gerekiyor. Aşağıdaki adımları takip edin veya Fotoğraf Çek seçeneğini kullanın.'
        );
      } else {
        setIsPermissionDenied(false);
        setCameraError(
          'Kamera başlatılamadı. Başka bir uygulamanın kamerayı kullanmadığından emin olun veya Fotoğraf Çek seçeneğini kullanın.'
        );
      }
      setIsCameraActive(false);
    }
  };

  const toggleCamera = () => {
    if (isCameraActive) {
      stopCamera();
    } else {
      startCamera(selectedCameraId || undefined);
    }
  };

  const handleSwitchCamera = async () => {
    const nextMode = selectedCameraId === 'environment' || !selectedCameraId ? 'user' : 'environment';
    setSelectedCameraId(nextMode);
    await startCamera(nextMode);
  };

  const toggleFlashlight = async () => {
    if (!streamControlRef.current || !isCameraActive) return;
    const nextState = !isFlashOn;
    const success = await streamControlRef.current.toggleFlash(nextState);
    if (success) {
      setIsFlashOn(nextState);
    } else {
      setScanWarning(
        'Flaş seçili kamerada desteklenmiyor. Lütfen ana arka kamerayı seçtiğinizden emin olun.'
      );
    }
  };

  const handlePhotoUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    if (!e.target.files || e.target.files.length === 0) return;
    const file = e.target.files[0];
    setScanWarning(null);
    try {
      const scannedText = await scanBarcodeFromImageFile(file);
      if (scannedText) {
        handleBarcodeScanned(scannedText, 'BARCODE_CAMERA');
      }
    } catch (err) {
      console.error('Fotoğraftan barkod okuma hatası:', err);
      setScanWarning(
        'Fotoğraftaki barkod okunamadı. Barkodun net ve iyi aydınlatılmış olduğundan emin olun.'
      );
    }
    e.target.value = '';
  };

  const applyScanToMatch = (
    matchProduct: Product,
    matchPkg: PackageItem,
    mode: ScanActionType,
    source: 'BARCODE_CAMERA' | 'BARCODE_USB' | 'MANUAL'
  ) => {
    const liveProduct =
      productsRef.current.find((p) => p.id === matchProduct.id) || matchProduct;
    const livePkg =
      liveProduct.packages.find((p) => p.koliId === matchPkg.koliId) || matchPkg;

    const currentSound = soundEnabledRef.current;
    const currentTargetStr = targetSetQtyRef.current;

    let parsedTargetVal: number | undefined;
    if (mode === 'SET') {
      const trimmedTarget = currentTargetStr.trim();
      const parsed = trimmedTarget === '' ? NaN : parseInt(trimmedTarget, 10);
      if (Number.isNaN(parsed) || parsed < 0) {
        if (currentSound) soundEffects.playErrorBuzz();
        setScanWarning('Miktar modu için geçerli bir hedef adet (0 veya üzeri) giriniz.');
        return false;
      }
      parsedTargetVal = parsed;
    }

    if (currentSound) {
      if (mode === 'OUT' && livePkg.quantity > 0) {
        soundEffects.playOutBeep();
      } else if (mode === 'OUT' && livePkg.quantity <= 0) {
        soundEffects.playErrorBuzz();
      } else {
        soundEffects.playSuccessBeep();
      }
    }

    const oldQty = livePkg.quantity;
    if (mode === 'OUT' && oldQty <= 0) {
      setScanWarning(`${liveProduct.name} (${livePkg.name}) stoğu zaten 0 adet.`);
    } else {
      setScanWarning(null);
    }

    const { updatedProduct } = onScanAction(
      liveProduct,
      livePkg,
      mode,
      source,
      parsedTargetVal
    );

    const setStatus = calculateCompleteSet(updatedProduct);
    const updatedPkg =
      updatedProduct.packages.find((p) => p.koliId === livePkg.koliId) || livePkg;

    const result: LastScanResult = {
      id: `scan-${Date.now()}-${Math.floor(Math.random() * 10000)}`,
      product: updatedProduct,
      pkg: updatedPkg,
      actionType: mode,
      oldQty,
      newQty: updatedPkg.quantity,
      completeSets: setStatus.completeSets,
      missingPackages: setStatus.missingPackagesForNextSet,
      timestamp: new Date().toLocaleTimeString('tr-TR', {
        hour: '2-digit',
        minute: '2-digit',
        second: '2-digit',
      }),
      source,
      targetQtyUsed: parsedTargetVal,
    };

    setPendingSharedChoice(null);
    setLastScan(result);
    setShowResultOverlay(true);
    setInlineQtyInput(updatedPkg.quantity.toString());
    setSessionScans((prev) => [result, ...prev.slice(0, 19)]);
    setManualBarcode('');

    if (inputSourceRef.current === 'USB_KEYBOARD') {
      inputRef.current?.focus();
    }
    return true;
  };

  const openReassignPickerForScan = (scan: LastScanResult) => {
    const norm = normalizeBarcode(scan.pkg.barcode);
    if (!norm) return;

    const matches: SharedMatchItem[] = [];
    for (const prod of productsRef.current) {
      for (const pkg of prod.packages) {
        if (normalizeBarcode(pkg.barcode) === norm) {
          matches.push({ product: prod, pkg });
        }
      }
    }
    if (matches.length <= 1) return;

    setScanWarning(null);
    setNotFoundAlert(null);
    setUnmatchedBarcode(null);
    setShowAssignDrawer(false);
    setPendingSharedChoice({
      barcode: scan.pkg.barcode.trim(),
      source: scan.source,
      matches,
      pickerMode: 'REASSIGN',
      previousScan: scan,
    });
    setShowResultOverlay(true);
  };

  const handleConfirmReassignMatch = (targetProd: Product, targetPkg: PackageItem) => {
    if (!pendingSharedChoice || !pendingSharedChoice.previousScan) return;
    const prevScan = pendingSharedChoice.previousScan;
    if (prevScan.wasUndone) {
      setPendingSharedChoice(null);
      return;
    }

    // Tapping the same item simply closes the picker
    if (targetProd.id === prevScan.product.id && targetPkg.koliId === prevScan.pkg.koliId) {
      setPendingSharedChoice(null);
      return;
    }

    if (!onReassignSharedScan) {
      applyScanToMatch(targetProd, targetPkg, prevScan.actionType, prevScan.source);
      return;
    }

    const res = onReassignSharedScan(
      prevScan.product.id,
      prevScan.pkg.koliId,
      prevScan.oldQty,
      targetProd.id,
      targetPkg.koliId,
      prevScan.actionType,
      prevScan.source,
      prevScan.targetQtyUsed
    );
    if (!res) return;

    if (soundEnabledRef.current) {
      soundEffects.playSuccessBeep();
    }

    const setStatus = calculateCompleteSet(res.updatedTargetProduct);
    const updatedTargetPkg =
      res.updatedTargetProduct.packages.find((p) => p.koliId === targetPkg.koliId) || targetPkg;

    const updatedResult: LastScanResult = {
      id: prevScan.id,
      product: res.updatedTargetProduct,
      pkg: updatedTargetPkg,
      actionType: prevScan.actionType,
      oldQty: res.targetOldQty,
      newQty: res.targetNewQty,
      completeSets: setStatus.completeSets,
      missingPackages: setStatus.missingPackagesForNextSet,
      timestamp: new Date().toLocaleTimeString('tr-TR', {
        hour: '2-digit',
        minute: '2-digit',
        second: '2-digit',
      }),
      source: prevScan.source,
      targetQtyUsed: prevScan.targetQtyUsed,
    };

    setPendingSharedChoice(null);
    setScanWarning(
      `Düzeltildi: ${prevScan.product.name} (${prevScan.oldQty} adet) → ${res.updatedTargetProduct.name} (${res.targetNewQty} adet)`
    );
    setLastScan(updatedResult);
    setShowResultOverlay(true);
    setInlineQtyInput(updatedTargetPkg.quantity.toString());
    setSessionScans((prev) =>
      prev.map((s) => (s.id === prevScan.id ? updatedResult : s))
    );

    if (inputSourceRef.current === 'USB_KEYBOARD') {
      inputRef.current?.focus();
    }
  };

  const handleUndoLastScan = () => {
    if (!lastScan || !onUndoScan || lastScan.oldQty === lastScan.newQty) return;
    const res = onUndoScan(lastScan.product.id, lastScan.pkg.koliId, lastScan.oldQty);
    if (!res) return;

    if (soundEnabledRef.current) soundEffects.playOutBeep();
    const setStatus = calculateCompleteSet(res.updatedProduct);
    const updatedPkg =
      res.updatedProduct.packages.find((p) => p.koliId === lastScan.pkg.koliId) || lastScan.pkg;

    const reverted: LastScanResult = {
      ...lastScan,
      product: res.updatedProduct,
      pkg: updatedPkg,
      newQty: res.restoredQty,
      oldQty: res.restoredQty,
      completeSets: setStatus.completeSets,
      missingPackages: setStatus.missingPackagesForNextSet,
      timestamp: new Date().toLocaleTimeString('tr-TR', {
        hour: '2-digit',
        minute: '2-digit',
        second: '2-digit',
      }),
      wasUndone: true,
    };

    setLastScan(reverted);
    setInlineQtyInput(String(res.restoredQty));
    setSessionScans((prev) => prev.filter((s) => s.id !== lastScan.id));
    setScanWarning(`Geri alındı: ${res.updatedProduct.name} (${res.restoredQty} adet).`);
  };

  const handleBarcodeScanned = (
    scannedBarcode: string,
    source: 'BARCODE_CAMERA' | 'BARCODE_USB' | 'MANUAL'
  ) => {
    const cleanInput = scannedBarcode.trim();
    if (!cleanInput) return;

    const currentMode = scanModeRef.current;
    const currentProducts = productsRef.current;
    const currentSound = soundEnabledRef.current;
    const currentTargetStr = targetSetQtyRef.current;

    setScanWarning(null);
    setNotFoundAlert(null);
    setUnmatchedBarcode(null);
    setShowAssignDrawer(false);
    setPendingSharedChoice(null);

    const query = cleanInput.toLowerCase();
    const barcodeMatches: SharedMatchItem[] = [];

    for (const prod of currentProducts) {
      for (const pkg of prod.packages) {
        const pkgBarcode = (pkg.barcode || '').trim().toLowerCase();
        if (pkgBarcode !== '' && pkgBarcode === query) {
          barcodeMatches.push({ product: prod, pkg });
        }
      }
    }

    let matches = barcodeMatches;

    // Fallback: match koliId or non-empty SKU only if no barcode matched
    if (matches.length === 0) {
      const fallbackMatches: SharedMatchItem[] = [];
      for (const prod of currentProducts) {
        const prodSku = (prod.sku || '').trim().toLowerCase();
        for (const pkg of prod.packages) {
          if (
            pkg.koliId.toLowerCase() === query ||
            (prodSku !== '' && prodSku === query)
          ) {
            fallbackMatches.push({ product: prod, pkg });
          }
        }
      }
      matches = fallbackMatches;
    }

    if (matches.length === 0) {
      if (currentSound) soundEffects.playErrorBuzz();
      setNotFoundAlert(`"${cleanInput}" barkoduna sahip koli bulunamadı.`);
      setUnmatchedBarcode(cleanInput);
      setShowResultOverlay(true);
      setManualBarcode('');
      return;
    }

    if (currentMode === 'SET') {
      const trimmedTarget = currentTargetStr.trim();
      const parsed = trimmedTarget === '' ? NaN : parseInt(trimmedTarget, 10);
      if (Number.isNaN(parsed) || parsed < 0) {
        if (currentSound) soundEffects.playErrorBuzz();
        setScanWarning('Miktar modu için geçerli bir hedef adet (0 veya üzeri) giriniz.');
        return;
      }
    }

    if (matches.length === 1) {
      applyScanToMatch(matches[0].product, matches[0].pkg, currentMode, source);
      return;
    }

    // Multiple products share this barcode -> ask user which product it belongs to
    setPendingSharedChoice({
      barcode: cleanInput,
      source,
      matches,
      pickerMode: 'PICK',
    });
    setShowResultOverlay(true);
    setManualBarcode('');
  };

  const handleFormSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!manualBarcode.trim()) return;
    handleBarcodeScanned(manualBarcode.trim(), 'BARCODE_USB');
  };

  const handleQuickCardAction = (action: 'IN' | 'OUT' | 'SET', customVal?: number) => {
    if (!lastScan) return;
    const liveProduct =
      productsRef.current.find((p) => p.id === lastScan.product.id) || lastScan.product;
    const livePkg =
      liveProduct.packages.find((p) => p.koliId === lastScan.pkg.koliId) || lastScan.pkg;

    if (action === 'OUT' && livePkg.quantity <= 0) {
      if (soundEnabledRef.current) soundEffects.playErrorBuzz();
      setScanWarning(`${liveProduct.name} (${livePkg.name}) stoğu zaten 0 adet.`);
      return;
    }

    if (action === 'SET' && (typeof customVal !== 'number' || Number.isNaN(customVal) || customVal < 0)) {
      setScanWarning('Geçerli bir hedef adet (0 veya üzeri) giriniz.');
      return;
    }

    setScanWarning(null);
    if (soundEnabledRef.current) {
      if (action === 'OUT') soundEffects.playOutBeep();
      else soundEffects.playSuccessBeep();
    }

    const oldQty = livePkg.quantity;
    const targetValue = action === 'SET' ? Math.floor(customVal!) : undefined;

    const { updatedProduct } = onScanAction(liveProduct, livePkg, action, 'MANUAL', targetValue);
    const setStatus = calculateCompleteSet(updatedProduct);
    const updatedPkg = updatedProduct.packages.find((p) => p.koliId === livePkg.koliId) || livePkg;

    const newResult: LastScanResult = {
      id: `scan-${Date.now()}-${Math.floor(Math.random() * 10000)}`,
      product: updatedProduct,
      pkg: updatedPkg,
      actionType: action,
      oldQty,
      newQty: updatedPkg.quantity,
      completeSets: setStatus.completeSets,
      missingPackages: setStatus.missingPackagesForNextSet,
      timestamp: new Date().toLocaleTimeString('tr-TR', {
        hour: '2-digit',
        minute: '2-digit',
        second: '2-digit',
      }),
      source: 'MANUAL',
      targetQtyUsed: targetValue,
    };

    setLastScan(newResult);
    setShowResultOverlay(true);
    setInlineQtyInput(updatedPkg.quantity.toString());
    setSessionScans((prev) => [
      newResult,
      ...prev
        .filter(
          (s) => !(s.product.id === liveProduct.id && s.pkg.koliId === livePkg.koliId)
        )
        .slice(0, 19),
    ]);
  };

  const handleAssignBarcodeToPackage = () => {
    if (!unmatchedBarcode || !selectedAssignProdId || !selectedAssignKoliId) return;

    const cleanBarcode = unmatchedBarcode.trim();
    const targetProd = productsRef.current.find((p) => p.id === selectedAssignProdId);
    if (!targetProd) return;

    const targetPkg = targetProd.packages.find((p) => p.koliId === selectedAssignKoliId);
    if (!targetPkg) return;

    let finalProd: Product;
    let finalPkg: PackageItem;

    if (onAssignBarcodeToPackage) {
      const assigned = onAssignBarcodeToPackage(
        selectedAssignProdId,
        selectedAssignKoliId,
        cleanBarcode
      );
      if (!assigned) return;
      finalProd = assigned.updatedProduct;
      finalPkg = assigned.updatedPkg;
    } else {
      finalPkg = { ...targetPkg, barcode: cleanBarcode };
      finalProd = {
        ...targetProd,
        packages: targetProd.packages.map((p) =>
          p.koliId === selectedAssignKoliId ? finalPkg : p
        ),
        updatedAt: new Date().toISOString(),
      };
    }

    if (soundEnabledRef.current) soundEffects.playSuccessBeep();
    const setStatus = calculateCompleteSet(finalProd);

    const result: LastScanResult = {
      id: `scan-${Date.now()}-${Math.floor(Math.random() * 10000)}`,
      product: finalProd,
      pkg: finalPkg,
      actionType: 'INFO',
      oldQty: finalPkg.quantity,
      newQty: finalPkg.quantity,
      completeSets: setStatus.completeSets,
      missingPackages: setStatus.missingPackagesForNextSet,
      timestamp: new Date().toLocaleTimeString('tr-TR', {
        hour: '2-digit',
        minute: '2-digit',
        second: '2-digit',
      }),
      source: 'MANUAL',
    };

    setLastScan(result);
    setInlineQtyInput(finalPkg.quantity.toString());
    setShowResultOverlay(true);
    setNotFoundAlert(null);
    setUnmatchedBarcode(null);
    setShowAssignDrawer(false);
    setScanWarning(null);
  };

  if (!isOpen) return null;

  const isCameraMode = inputSource === 'CAMERA';

  // Reusable Scan Result Card (compact on mobile camera overlay, full on desktop/manual)
  const renderNotFoundPanel = (compact: boolean) => {
    if (!notFoundAlert) return null;
    return (
      <div
        className={`${
          compact ? 'p-3.5 rounded-t-2xl border-t shadow-2xl' : 'p-4 mb-4 rounded-xl border-2'
        } bg-rose-50 border-rose-300 space-y-2.5 text-gray-900`}
      >
        <div className="flex items-start justify-between gap-2">
          <div className="flex items-center gap-2 text-rose-800 min-w-0">
            <AlertTriangle className="w-5 h-5 text-rose-600 shrink-0" />
            <div className="text-xs sm:text-sm font-bold leading-snug">{notFoundAlert}</div>
          </div>
          {compact && (
            <button
              type="button"
              onClick={() => {
                setNotFoundAlert(null);
                setUnmatchedBarcode(null);
                setShowAssignDrawer(false);
                setShowResultOverlay(false);
              }}
              className="p-1.5 text-rose-700 hover:bg-rose-100 rounded-lg shrink-0"
              aria-label="Kapat"
            >
              <X className="w-4 h-4" />
            </button>
          )}
        </div>

        {unmatchedBarcode && (
          <div className="flex flex-col sm:flex-row gap-2">
            {onOpenAddProductWithBarcode && (
              <button
                type="button"
                onClick={() => {
                  onClose();
                  onOpenAddProductWithBarcode(unmatchedBarcode);
                }}
                className="flex-1 min-h-[42px] py-2 px-3 bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-bold rounded-xl transition flex items-center justify-center gap-1.5"
              >
                <Plus className="w-4 h-4" />
                <span>Yeni Ürün/Koli Ekle</span>
              </button>
            )}

            <button
              type="button"
              onClick={() => setShowAssignDrawer(!showAssignDrawer)}
              className="flex-1 min-h-[42px] py-2 px-3 bg-gray-900 hover:bg-gray-800 text-amber-400 text-xs font-bold rounded-xl transition flex items-center justify-center gap-1.5"
            >
              <LinkIcon className="w-4 h-4" />
              <span>Mevcut Koliye Bağla</span>
            </button>
          </div>
        )}

        {showAssignDrawer && (
          <div className="bg-white p-3 rounded-xl border border-rose-200 text-xs space-y-2.5 text-gray-900">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              <select
                value={selectedAssignProdId}
                onChange={(e) => {
                  setSelectedAssignProdId(e.target.value);
                  const prod = products.find((p) => p.id === e.target.value);
                  if (prod && prod.packages.length > 0) {
                    setSelectedAssignKoliId(prod.packages[0].koliId);
                  } else {
                    setSelectedAssignKoliId('');
                  }
                }}
                className="w-full min-h-[40px] p-2 border border-gray-300 rounded-lg text-xs font-semibold"
              >
                <option value="">Ürün Seçiniz...</option>
                {products.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.name}
                  </option>
                ))}
              </select>

              <select
                value={selectedAssignKoliId}
                onChange={(e) => setSelectedAssignKoliId(e.target.value)}
                disabled={!selectedAssignProdId}
                className="w-full min-h-[40px] p-2 border border-gray-300 rounded-lg text-xs font-semibold disabled:bg-gray-100"
              >
                <option value="">Koli Seçiniz...</option>
                {products
                  .find((p) => p.id === selectedAssignProdId)
                  ?.packages.map((pkg) => (
                    <option key={pkg.koliId} value={pkg.koliId}>
                      {pkg.name} ({pkg.barcode || 'Barkodsuz'})
                    </option>
                  ))}
              </select>
            </div>

            <button
              type="button"
              onClick={handleAssignBarcodeToPackage}
              disabled={!selectedAssignProdId || !selectedAssignKoliId}
              className="w-full min-h-[40px] py-2 bg-amber-500 hover:bg-amber-400 disabled:bg-gray-300 text-gray-950 font-bold rounded-lg text-xs transition"
            >
              Barkodu Bağla
            </button>
          </div>
        )}
      </div>
    );
  };

  const renderSharedChoicePanel = (compact: boolean) => {
    if (!pendingSharedChoice) return null;

    const isReassign =
      pendingSharedChoice.pickerMode === 'REASSIGN' && Boolean(pendingSharedChoice.previousScan);
    const activeActionMode = isReassign
      ? pendingSharedChoice.previousScan!.actionType
      : scanMode;

    const parsedSetTarget = (() => {
      if (isReassign && typeof pendingSharedChoice.previousScan?.targetQtyUsed === 'number') {
        return pendingSharedChoice.previousScan.targetQtyUsed;
      }
      const trimmed = targetSetQty.trim();
      if (trimmed === '') return null;
      const n = parseInt(trimmed, 10);
      return Number.isNaN(n) || n < 0 ? null : n;
    })();

    const modeBadgeClasses =
      activeActionMode === 'IN'
        ? 'bg-emerald-600 text-white'
        : activeActionMode === 'OUT'
        ? 'bg-rose-600 text-white'
        : activeActionMode === 'SET'
        ? 'bg-purple-700 text-white'
        : 'bg-blue-600 text-white';

    const modeLabel =
      activeActionMode === 'IN'
        ? '+1 Giriş'
        : activeActionMode === 'OUT'
        ? '-1 Çıkış'
        : activeActionMode === 'SET'
        ? parsedSetTarget !== null
          ? `Miktar → ${parsedSetTarget}`
          : 'Miktar Belirle'
        : 'Sorgula';

    return (
      <div
        className={`${
          compact
            ? 'p-3.5 rounded-t-2xl border-t-2 shadow-2xl'
            : 'p-4 sm:p-5 rounded-2xl border-2 mb-4 shadow-sm'
        } ${isReassign ? 'bg-amber-50 border-amber-400' : 'bg-blue-50 border-blue-400'} text-gray-900 space-y-3`}
      >
        <div className="flex items-start justify-between gap-2">
          <div className="min-w-0 space-y-1">
            <div className="flex flex-wrap items-center gap-1.5">
              <span
                className={`inline-flex items-center gap-1 px-2 py-0.5 rounded border text-[10px] font-bold ${
                  isReassign
                    ? 'bg-amber-100 border-amber-300 text-amber-900'
                    : 'bg-blue-100 border-blue-300 text-blue-800'
                }`}
              >
                {isReassign ? (
                  <ArrowLeftRight className="w-3 h-3 shrink-0" />
                ) : (
                  <LinkIcon className="w-3 h-3 shrink-0" />
                )}
                {isReassign ? 'Yanlış Ürün Düzeltme' : 'Ortak Barkod'}
              </span>
              <span className={`px-2 py-0.5 rounded text-[10px] font-bold ${modeBadgeClasses}`}>
                {modeLabel}
              </span>
            </div>
            <h4 className="text-base sm:text-lg font-black text-gray-950 leading-tight">
              {isReassign ? 'Doğru ürünü seçin' : 'Bu hangi ürünün?'}
            </h4>
            <p className="text-[11px] font-mono text-gray-600 truncate">
              {isReassign
                ? `Önceki işlem (${pendingSharedChoice.previousScan!.product.name}) geri alınıp seçtiğiniz ürüne aktarılır`
                : `Barkod: ${pendingSharedChoice.barcode} · Dokunulan ürünün stoğu güncellenir`}
            </p>
          </div>

          <button
            type="button"
            onClick={() => {
              setPendingSharedChoice(null);
              if (inputSourceRef.current === 'USB_KEYBOARD') {
                inputRef.current?.focus();
              }
            }}
            className="p-1.5 text-gray-500 hover:text-gray-800 hover:bg-black/5 rounded-lg shrink-0"
            aria-label="Seçimi iptal et"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className={`space-y-2 ${compact ? 'max-h-[38vh]' : 'max-h-72'} overflow-y-auto pr-0.5`}>
          {pendingSharedChoice.matches.map((match) => {
            const liveProd =
              products.find((p) => p.id === match.product.id) || match.product;
            const livePkg =
              liveProd.packages.find((p) => p.koliId === match.pkg.koliId) || match.pkg;
            const setStatus = calculateCompleteSet(liveProd);
            const isPkgMissing = setStatus.missingPackagesToReachMax.some(
              (m) => m.koliIndex === livePkg.koliIndex
            );
            const isAllZero = setStatus.maxPackageQty === 0;
            const isCurrentlySelected =
              isReassign &&
              pendingSharedChoice.previousScan!.product.id === liveProd.id &&
              pendingSharedChoice.previousScan!.pkg.koliId === livePkg.koliId;

            let previewText = 'Görüntüle';
            let previewClass = 'text-blue-700 bg-blue-100 border-blue-200';
            if (isCurrentlySelected) {
              previewText = 'Seçili';
              previewClass = 'text-amber-900 bg-amber-100 border-amber-300';
            } else if (activeActionMode === 'IN') {
              previewText = `→ ${livePkg.quantity + 1}`;
              previewClass = 'text-emerald-800 bg-emerald-100 border-emerald-300';
            } else if (activeActionMode === 'OUT') {
              previewText = `→ ${Math.max(0, livePkg.quantity - 1)}`;
              previewClass = 'text-rose-800 bg-rose-100 border-rose-300';
            } else if (activeActionMode === 'SET') {
              previewText = parsedSetTarget !== null ? `→ ${parsedSetTarget}` : 'Miktar girin';
              previewClass = 'text-purple-800 bg-purple-100 border-purple-300';
            }

            return (
              <button
                key={`${liveProd.id}-${livePkg.koliId}`}
                type="button"
                onClick={() => {
                  if (isReassign) {
                    handleConfirmReassignMatch(liveProd, livePkg);
                  } else {
                    applyScanToMatch(
                      liveProd,
                      livePkg,
                      scanModeRef.current,
                      pendingSharedChoice.source
                    );
                  }
                }}
                className={`w-full min-h-[60px] p-3 bg-white active:scale-[0.99] border rounded-xl shadow-sm transition text-left flex items-center justify-between gap-3 ${
                  isCurrentlySelected
                    ? 'border-amber-400 bg-amber-50/70'
                    : isReassign
                    ? 'border-amber-200 hover:bg-amber-100/60 hover:border-amber-400'
                    : 'border-blue-200 hover:bg-blue-100/70 hover:border-blue-400'
                }`}
              >
                <div className="min-w-0 flex-1 space-y-0.5">
                  <div className="flex items-center gap-1.5 min-w-0">
                    <span className="text-sm font-extrabold text-gray-950 truncate">
                      {liveProd.name}
                    </span>
                    {isCurrentlySelected ? (
                      <span className="px-1.5 py-0.5 rounded bg-amber-200 text-amber-950 text-[10px] font-bold shrink-0">
                        Şu an seçili
                      </span>
                    ) : isPkgMissing ? (
                      <span className="px-1.5 py-0.5 rounded bg-rose-100 text-rose-700 border border-rose-200 text-[10px] font-bold shrink-0">
                        Eksik
                      </span>
                    ) : isAllZero ? (
                      <span className="px-1.5 py-0.5 rounded bg-gray-100 text-gray-600 border border-gray-200 text-[10px] font-bold shrink-0">
                        Stok Yok
                      </span>
                    ) : (
                      <span className="px-1.5 py-0.5 rounded bg-emerald-100 text-emerald-700 border border-emerald-200 text-[10px] font-bold shrink-0">
                        Tamam
                      </span>
                    )}
                  </div>
                  <div className="text-[11px] text-gray-600 truncate">
                    Koli {livePkg.koliIndex}/{liveProd.packages.length} · {livePkg.name}
                  </div>
                </div>

                <div className="flex flex-col items-end shrink-0 gap-1 tabular-nums">
                  <span className="text-[11px] font-semibold text-gray-500">
                    Mevcut: <strong className="text-gray-900">{livePkg.quantity}</strong>
                  </span>
                  <span
                    className={`px-2 py-0.5 rounded-md border text-xs font-extrabold ${previewClass}`}
                  >
                    {previewText}
                  </span>
                </div>
              </button>
            );
          })}
        </div>
      </div>
    );
  };

  const renderLastScanCard = (compact: boolean) => {
    if (!lastScan) return null;
    const accentClasses =
      lastScan.actionType === 'IN'
        ? 'bg-emerald-50 border-emerald-400'
        : lastScan.actionType === 'OUT'
        ? 'bg-rose-50 border-rose-400'
        : lastScan.actionType === 'SET'
        ? 'bg-purple-50 border-purple-400'
        : 'bg-blue-50 border-blue-400';

    const iconColor =
      lastScan.actionType === 'IN'
        ? 'text-emerald-600'
        : lastScan.actionType === 'OUT'
        ? 'text-rose-600'
        : lastScan.actionType === 'SET'
        ? 'text-purple-600'
        : 'text-blue-600';

    const actionLabel =
      lastScan.actionType === 'IN'
        ? 'GİRİŞ YAPILDI'
        : lastScan.actionType === 'OUT'
        ? 'ÇIKIŞ YAPILDI'
        : lastScan.actionType === 'SET'
        ? 'MİKTAR GÜNCELLENDİ'
        : 'BİLGİ';

    return (
      <div
        className={`${
          compact ? 'p-3.5 rounded-t-2xl border-t-2 shadow-2xl' : 'p-4 sm:p-5 rounded-2xl border-2 mb-4 shadow-sm'
        } ${accentClasses} text-gray-900 space-y-3`}
      >
        <div className="flex items-start justify-between gap-2">
          <div className="flex items-start gap-2 min-w-0">
            <CheckCircle2 className={`w-5 h-5 shrink-0 mt-0.5 ${iconColor}`} />
            <div className="min-w-0">
              <div className="text-[11px] font-bold text-gray-600 tabular-nums">
                {actionLabel} · {lastScan.timestamp}
              </div>
              <div className="text-sm sm:text-base font-black text-gray-900 truncate">
                {lastScan.product.name}
              </div>
              <div className="text-xs text-gray-600 truncate">
                Koli {lastScan.pkg.koliIndex}/{lastScan.product.packages.length} · {lastScan.pkg.name}
                {lastScan.pkg.barcode ? ` · ${lastScan.pkg.barcode}` : ''}
              </div>
              {(() => {
                const norm = normalizeBarcode(lastScan.pkg.barcode);
                if (!norm) return null;
                const shared = sharedBarcodeMap.get(norm);
                if (!shared || shared.productCount <= 1) return null;
                return (
                  <div className="mt-1 inline-flex items-center gap-1 px-2 py-0.5 rounded bg-blue-50 border border-blue-200 text-[10px] font-bold text-blue-800 max-w-full">
                    <LinkIcon className="w-3 h-3 shrink-0" />
                    <span className="truncate">
                      Ortak · {shared.productCount} ürün ({shared.productNames.join(', ')})
                    </span>
                  </div>
                );
              })()}
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <div className="text-right tabular-nums">
              <div className="flex items-baseline justify-end gap-1.5 whitespace-nowrap">
                {lastScan.oldQty !== lastScan.newQty && (
                  <span className="text-xs text-gray-400 line-through">{lastScan.oldQty}</span>
                )}
                <span className="text-2xl font-black text-gray-950">{lastScan.newQty}</span>
              </div>
              <div className="text-[10px] font-semibold text-gray-500">adet</div>
            </div>
            {compact && (
              <button
                type="button"
                onClick={() => setShowResultOverlay(false)}
                className="p-1.5 text-gray-500 hover:text-gray-800 hover:bg-black/5 rounded-lg"
                aria-label="Sonucu gizle"
              >
                <X className="w-4 h-4" />
              </button>
            )}
          </div>
        </div>

        {/* Compact Quick Actions */}
        <div className="flex flex-wrap items-center gap-2 pt-2 border-t border-black/10">
          <button
            type="button"
            onClick={() => handleQuickCardAction('IN')}
            className="min-h-[40px] px-3 py-1.5 bg-emerald-600 hover:bg-emerald-700 text-white font-bold rounded-xl text-xs transition"
          >
            +1
          </button>

          <button
            type="button"
            onClick={() => handleQuickCardAction('OUT')}
            className="min-h-[40px] px-3 py-1.5 bg-rose-600 hover:bg-rose-700 text-white font-bold rounded-xl text-xs transition"
          >
            -1
          </button>

          <div className="flex items-center gap-1 bg-white/90 px-1.5 py-1 rounded-xl border border-gray-300">
            <input
              type="number"
              min="0"
              value={inlineQtyInput}
              onChange={(e) => setInlineQtyInput(e.target.value)}
              className="w-14 px-1.5 py-1 text-xs font-mono font-bold text-center border border-gray-200 rounded-lg focus:outline-none bg-white text-gray-900"
            />
            <button
              type="button"
              onClick={() => {
                const val = parseInt(inlineQtyInput, 10);
                if (!Number.isNaN(val) && val >= 0) {
                  handleQuickCardAction('SET', val);
                } else {
                  setScanWarning('Geçerli bir hedef adet (0 veya üzeri) giriniz.');
                }
              }}
              className="min-h-[30px] px-2.5 py-1 bg-purple-700 hover:bg-purple-800 text-white text-[11px] font-bold rounded-lg transition"
            >
              Ayarla
            </button>
          </div>

          <span className="ml-auto text-[11px] font-bold text-amber-800 flex items-center gap-1 tabular-nums">
            <PackageCheck className="w-3.5 h-3.5" />
            {lastScan.completeSets} Set
          </span>

          {onOpenEditProduct && !compact && (
            <button
              type="button"
              onClick={() => {
                onClose();
                onOpenEditProduct(lastScan.product);
              }}
              className="min-h-[40px] px-3 py-1.5 bg-gray-900 hover:bg-gray-800 text-amber-400 font-bold rounded-xl text-xs transition flex items-center gap-1"
            >
              <Edit3 className="w-3.5 h-3.5" />
              <span>Düzenle</span>
            </button>
          )}
        </div>

        {/* Correction Actions: Switch Shared Product & Undo Mistaken Scan */}
        {(() => {
          const norm = normalizeBarcode(lastScan.pkg.barcode);
          const shared = norm ? sharedBarcodeMap.get(norm) : undefined;
          const isShared = Boolean(!lastScan.wasUndone && shared && shared.productCount > 1);
          const canUndo = Boolean(onUndoScan && !lastScan.wasUndone && lastScan.oldQty !== lastScan.newQty);
          if (!isShared && !canUndo) return null;

          return (
            <div className="flex flex-wrap items-center gap-2 pt-2 border-t border-black/10">
              {isShared && (
                <button
                  type="button"
                  onClick={() => openReassignPickerForScan(lastScan)}
                  className="flex-1 min-h-[40px] px-3 py-1.5 bg-amber-100 hover:bg-amber-200 text-amber-950 border border-amber-300 font-bold rounded-xl text-xs transition flex items-center justify-center gap-1.5"
                >
                  <ArrowLeftRight className="w-3.5 h-3.5 shrink-0" />
                  <span>Yanlış Ürün mü? Değiştir</span>
                </button>
              )}
              {canUndo && (
                <button
                  type="button"
                  onClick={handleUndoLastScan}
                  className="min-h-[40px] px-3 py-1.5 bg-white hover:bg-gray-100 text-gray-800 border border-gray-300 font-bold rounded-xl text-xs transition flex items-center justify-center gap-1.5"
                >
                  <RotateCcw className="w-3.5 h-3.5 shrink-0" />
                  <span>Geri Al</span>
                </button>
              )}
            </div>
          );
        })()}

        {!compact && lastScan.missingPackages.length > 0 && (
          <div className="text-xs text-amber-900 bg-amber-100/70 px-3 py-2 rounded-xl border border-amber-200">
            <strong>Eksik Koliler:</strong>{' '}
            {lastScan.missingPackages
              .map((mp) => `Koli ${mp.koliIndex} (-${mp.missingCount})`)
              .join(', ')}
          </div>
        )}
      </div>
    );
  };

  return (
    <div
      className={`fixed inset-0 z-50 flex items-center justify-center ${
        isCameraMode ? 'bg-black sm:bg-black/70' : 'bg-white sm:bg-black/70'
      } sm:backdrop-blur-sm p-0 sm:p-4`}
    >
      <style>{`
        @keyframes scanLineMove {
          0% { top: 8%; }
          50% { top: 90%; }
          100% { top: 8%; }
        }
        .laser-line {
          animation: scanLineMove 2s ease-in-out infinite;
        }
      `}</style>

      <div
        className={`w-full h-[100dvh] sm:h-auto sm:max-h-[92vh] sm:max-w-3xl flex flex-col overflow-hidden sm:rounded-2xl sm:shadow-2xl sm:border ${
          isCameraMode
            ? 'bg-black text-white sm:bg-white sm:text-gray-900 sm:border-gray-200'
            : 'bg-white text-gray-900 sm:border-gray-200'
        }`}
      >
        {/* Compact Top Header (~52px on mobile) */}
        <div className="flex items-center justify-between px-3 sm:px-5 h-14 bg-gray-900 text-white shrink-0 border-b border-gray-800">
          <div className="flex items-center gap-2 min-w-0">
            <Barcode className="w-5 h-5 text-amber-400 shrink-0" />
            <h3 className="text-sm sm:text-base font-bold truncate">Barkod Tara</h3>
          </div>

          <div className="flex items-center gap-1 shrink-0">
            {/* Single Flash Button in Camera Mode */}
            {isCameraMode && isCameraActive && (
              <button
                type="button"
                onClick={toggleFlashlight}
                className={`min-h-[44px] min-w-[44px] px-2.5 rounded-xl text-xs font-bold transition flex items-center justify-center gap-1 ${
                  isFlashOn
                    ? 'bg-amber-400 text-gray-950'
                    : 'text-amber-400 hover:bg-gray-800'
                }`}
                title="Flaş Aç / Kapat"
                aria-label="Flaş Aç veya Kapat"
              >
                {isFlashOn ? <ZapOff className="w-4 h-4" /> : <Zap className="w-4 h-4" />}
                <span className="hidden sm:inline">{isFlashOn ? 'Flaş Açık' : 'Flaş'}</span>
              </button>
            )}

            {/* Switch Camera in Camera Mode */}
            {isCameraMode && (
              <button
                type="button"
                onClick={handleSwitchCamera}
                className="min-h-[44px] min-w-[44px] px-2 text-gray-200 hover:text-white rounded-xl hover:bg-gray-800 transition flex items-center justify-center"
                title="Kamerayı Çevir"
                aria-label="Kamerayı Çevir"
              >
                <RefreshCw className="w-4 h-4" />
              </button>
            )}

            <button
              type="button"
              onClick={() => setSoundEnabled(!soundEnabled)}
              className="min-h-[44px] min-w-[44px] text-gray-300 hover:text-white rounded-xl hover:bg-gray-800 transition flex items-center justify-center"
              title={soundEnabled ? 'Sesli Uyarı Açık' : 'Sesli Uyarı Kapalı'}
              aria-label="Ses Ayarı"
            >
              {soundEnabled ? (
                <Volume2 className="w-4 h-4 text-amber-400" />
              ) : (
                <VolumeX className="w-4 h-4" />
              )}
            </button>

            <button
              type="button"
              onClick={onClose}
              className="min-h-[44px] min-w-[44px] text-gray-300 hover:text-white rounded-xl hover:bg-gray-800 transition flex items-center justify-center"
              aria-label="Kapat"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* Compact Single-Line Scan Mode Strip */}
        <div
          className={`px-2.5 sm:px-4 py-2 border-b shrink-0 ${
            isCameraMode
              ? 'bg-gray-950 border-gray-800 sm:bg-gray-50 sm:border-gray-200'
              : 'bg-gray-50 border-gray-200'
          }`}
        >
          <div className="grid grid-cols-4 gap-1.5">
            <button
              type="button"
              onClick={() => setScanMode('IN')}
              className={`min-h-[40px] px-1.5 rounded-xl font-bold text-[11px] sm:text-xs transition flex items-center justify-center gap-1 whitespace-nowrap ${
                scanMode === 'IN'
                  ? 'bg-emerald-600 text-white shadow-sm'
                  : isCameraMode
                  ? 'bg-gray-900 text-gray-300 sm:bg-white sm:text-gray-700 sm:border sm:border-gray-200'
                  : 'bg-white text-gray-700 border border-gray-200'
              }`}
            >
              <ArrowDownCircle className="w-3.5 h-3.5 shrink-0" />
              <span>+1 Giriş</span>
            </button>

            <button
              type="button"
              onClick={() => setScanMode('OUT')}
              className={`min-h-[40px] px-1.5 rounded-xl font-bold text-[11px] sm:text-xs transition flex items-center justify-center gap-1 whitespace-nowrap ${
                scanMode === 'OUT'
                  ? 'bg-rose-600 text-white shadow-sm'
                  : isCameraMode
                  ? 'bg-gray-900 text-gray-300 sm:bg-white sm:text-gray-700 sm:border sm:border-gray-200'
                  : 'bg-white text-gray-700 border border-gray-200'
              }`}
            >
              <ArrowUpCircle className="w-3.5 h-3.5 shrink-0" />
              <span>-1 Çıkış</span>
            </button>

            <button
              type="button"
              onClick={() => setScanMode('SET')}
              className={`min-h-[40px] px-1.5 rounded-xl font-bold text-[11px] sm:text-xs transition flex items-center justify-center gap-1 whitespace-nowrap ${
                scanMode === 'SET'
                  ? 'bg-purple-600 text-white shadow-sm'
                  : isCameraMode
                  ? 'bg-gray-900 text-gray-300 sm:bg-white sm:text-gray-700 sm:border sm:border-gray-200'
                  : 'bg-white text-gray-700 border border-gray-200'
              }`}
            >
              <Sliders className="w-3.5 h-3.5 shrink-0" />
              <span>Miktar</span>
            </button>

            <button
              type="button"
              onClick={() => setScanMode('INFO')}
              className={`min-h-[40px] px-1.5 rounded-xl font-bold text-[11px] sm:text-xs transition flex items-center justify-center gap-1 whitespace-nowrap ${
                scanMode === 'INFO'
                  ? 'bg-blue-600 text-white shadow-sm'
                  : isCameraMode
                  ? 'bg-gray-900 text-gray-300 sm:bg-white sm:text-gray-700 sm:border sm:border-gray-200'
                  : 'bg-white text-gray-700 border border-gray-200'
              }`}
            >
              <Search className="w-3.5 h-3.5 shrink-0" />
              <span>Sorgula</span>
            </button>
          </div>

          {/* Target Qty Input directly visible in Camera mode when Miktar (SET) is selected */}
          {isCameraMode && scanMode === 'SET' && (
            <div className="mt-2 flex items-center gap-2">
              <label
                htmlFor="camera-target-qty"
                className="text-[11px] font-bold text-purple-300 sm:text-purple-800 whitespace-nowrap"
              >
                Hedef Adet:
              </label>
              <input
                id="camera-target-qty"
                type="number"
                min="0"
                value={targetSetQty}
                onChange={(e) => {
                  setTargetSetQty(e.target.value);
                  setScanWarning(null);
                }}
                placeholder="Örn: 5"
                className="flex-1 min-h-[38px] px-3 py-1 rounded-xl border border-purple-500/70 bg-gray-900 sm:bg-white text-white sm:text-gray-900 text-sm font-mono font-bold focus:outline-none focus:border-purple-400"
              />
            </div>
          )}

          {scanWarning && (
            <div className="mt-2 px-3 py-1.5 rounded-lg bg-amber-500/20 border border-amber-400/50 text-amber-200 sm:bg-amber-50 sm:text-amber-900 sm:border-amber-300 text-xs font-semibold flex items-center gap-1.5">
              <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
              <span>{scanWarning}</span>
            </div>
          )}
        </div>

        {/* Desktop Source Tabs (hidden on mobile camera mode to maximize viewfinder) */}
        <div
          className={`px-4 pt-3 pb-2 shrink-0 ${
            isCameraMode ? 'hidden sm:flex' : 'flex'
          } items-center gap-2 bg-white`}
        >
          <button
            type="button"
            onClick={() => setInputSource('USB_KEYBOARD')}
            className={`flex-1 min-h-[42px] flex items-center justify-center gap-2 px-3 rounded-xl text-xs sm:text-sm font-semibold border transition ${
              inputSource === 'USB_KEYBOARD'
                ? 'bg-amber-50 border-amber-500 text-amber-900'
                : 'bg-white border-gray-200 text-gray-600 hover:bg-gray-50'
            }`}
          >
            <Keyboard className="w-4 h-4 text-amber-600 shrink-0" />
            <span>USB / Manuel</span>
          </button>
          <button
            type="button"
            onClick={() => setInputSource('CAMERA')}
            className={`flex-1 min-h-[42px] flex items-center justify-center gap-2 px-3 rounded-xl text-xs sm:text-sm font-semibold border transition ${
              inputSource === 'CAMERA'
                ? 'bg-amber-50 border-amber-500 text-amber-900'
                : 'bg-white border-gray-200 text-gray-600 hover:bg-gray-50'
            }`}
          >
            <Camera className="w-4 h-4 text-amber-600 shrink-0" />
            <span>Canlı Kamera</span>
          </button>
        </div>

        {/* BODY: Full-screen Live Camera on Mobile OR Roomy USB/Desktop Area */}
        {isCameraMode ? (
          <div className="flex-1 min-h-0 flex flex-col sm:overflow-y-auto sm:p-4 sm:pt-2 bg-black sm:bg-white">
            {/* Video Viewport: edge-to-edge full height on mobile */}
            <div className="relative flex-1 min-h-0 w-full bg-black overflow-hidden flex items-center justify-center sm:flex-none sm:h-[360px] sm:rounded-2xl sm:border sm:border-gray-800">
              <video
                ref={videoRef}
                className="w-full h-full object-cover sm:object-contain bg-black"
                playsInline
                autoPlay
                muted
              />

              {/* Centered Targeting Frame */}
              {isCameraActive && !cameraError && (
                <div className="absolute inset-0 pointer-events-none flex flex-col items-center justify-center px-6">
                  <div className="w-full max-w-[320px] aspect-[16/10] border-2 border-amber-400/75 rounded-2xl relative overflow-hidden shadow-[0_0_0_9999px_rgba(0,0,0,0.32)]">
                    <div className="laser-line absolute left-2 right-2 h-0.5 bg-amber-400 shadow-[0_0_10px_#f59e0b]" />
                    <div className="absolute top-0 left-0 w-6 h-6 border-t-4 border-l-4 border-amber-400 rounded-tl-xl" />
                    <div className="absolute top-0 right-0 w-6 h-6 border-t-4 border-r-4 border-amber-400 rounded-tr-xl" />
                    <div className="absolute bottom-0 left-0 w-6 h-6 border-b-4 border-l-4 border-amber-400 rounded-bl-xl" />
                    <div className="absolute bottom-0 right-0 w-6 h-6 border-b-4 border-r-4 border-amber-400 rounded-br-xl" />
                  </div>
                  <p className="mt-4 text-xs font-medium text-white/90 bg-black/50 backdrop-blur-xs px-3 py-1 rounded-full">
                    Barkodu çerçeve içine getirin
                  </p>
                </div>
              )}

              {/* Camera Error / Permission Overlay */}
              {cameraError && (
                <div className="absolute inset-0 bg-gray-950/95 p-5 flex flex-col items-center justify-center overflow-y-auto z-20">
                  <div className="w-full max-w-sm bg-gray-900 border border-rose-700/70 rounded-2xl p-4 text-white space-y-3">
                    <div className="flex items-start gap-2.5">
                      <Lock className="w-5 h-5 text-rose-400 shrink-0 mt-0.5" />
                      <div>
                        <h4 className="text-sm font-bold text-rose-200">
                          {isPermissionDenied ? 'Kamera İzni Engellendi' : 'Kamera Başlatılamadı'}
                        </h4>
                        <p className="text-xs text-gray-300 mt-1 leading-relaxed">{cameraError}</p>
                      </div>
                    </div>

                    {isPermissionDenied && (
                      <div className="bg-gray-950/70 p-3 rounded-xl border border-gray-800 space-y-1 text-xs text-gray-300">
                        <div className="font-semibold text-amber-300 flex items-center gap-1.5">
                          <Info className="w-3.5 h-3.5 shrink-0" />
                          <span>İzni açmak için:</span>
                        </div>
                        <p>1. Adres çubuğundaki kilit/ayar simgesine dokunun.</p>
                        <p>2. Kamera iznini <strong>İzin Ver</strong> yapın.</p>
                        <p>3. Aşağıdaki <strong>Yeniden Başlat</strong> butonuna basın.</p>
                      </div>
                    )}

                    <div className="flex flex-col gap-2 pt-1">
                      <button
                        type="button"
                        onClick={() => startCamera(selectedCameraId || undefined)}
                        className="w-full min-h-[44px] px-4 py-2 bg-amber-500 hover:bg-amber-400 text-gray-950 font-bold rounded-xl text-xs transition flex items-center justify-center gap-1.5"
                      >
                        <RefreshCw className="w-4 h-4" />
                        <span>Kamerayı Yeniden Başlat</span>
                      </button>

                      <label className="w-full min-h-[44px] cursor-pointer px-4 py-2 bg-emerald-600 hover:bg-emerald-500 text-white font-bold rounded-xl text-xs transition flex items-center justify-center gap-1.5">
                        <Camera className="w-4 h-4" />
                        <span>Fotoğraf Çek & Okut</span>
                        <input
                          type="file"
                          accept="image/*"
                          capture="environment"
                          onChange={handlePhotoUpload}
                          className="hidden"
                        />
                      </label>

                      <button
                        type="button"
                        onClick={() => {
                          stopCamera();
                          setInputSource('USB_KEYBOARD');
                        }}
                        className="w-full min-h-[44px] px-4 py-2 bg-gray-800 hover:bg-gray-700 text-gray-200 font-semibold rounded-xl text-xs border border-gray-700 transition"
                      >
                        Manuel / USB Girişine Geç
                      </button>
                    </div>
                  </div>
                </div>
              )}

              {/* Mobile Bottom Shared-Choice / Result / Not-Found Overlay Sheet */}
              {showResultOverlay && (pendingSharedChoice || notFoundAlert || lastScan) && (
                <div className="sm:hidden absolute inset-x-0 bottom-0 z-30 max-h-[70%] overflow-y-auto">
                  {pendingSharedChoice
                    ? renderSharedChoicePanel(true)
                    : notFoundAlert
                    ? renderNotFoundPanel(true)
                    : renderLastScanCard(true)}
                </div>
              )}

              {/* Subtle Toggle Pill to Re-open Last Scan on Mobile */}
              {!showResultOverlay && !pendingSharedChoice && lastScan && !cameraError && (
                <button
                  type="button"
                  onClick={() => setShowResultOverlay(true)}
                  className="sm:hidden absolute bottom-3 left-1/2 -translate-x-1/2 z-20 px-3.5 py-2 rounded-full bg-gray-900/90 border border-gray-700 text-white text-xs font-semibold backdrop-blur-md flex items-center gap-1.5 shadow-lg max-w-[90%]"
                >
                  <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
                  <span className="truncate">
                    Son: {lastScan.product.name} ({lastScan.newQty})
                  </span>
                </button>
              )}
            </div>

            {/* Bottom Thumb Controls Bar */}
            <div className="shrink-0 bg-gray-950 border-t border-gray-800 px-3 py-2.5 pb-[max(0.625rem,env(safe-area-inset-bottom))] sm:bg-gray-50 sm:border sm:border-gray-200 sm:rounded-xl sm:mt-3 sm:pb-2.5 flex flex-col gap-2">
              {availableCameras.length > 1 && (
                <select
                  value={selectedCameraId || 'environment'}
                  onChange={(e) => {
                    const newCamId = e.target.value;
                    setSelectedCameraId(newCamId);
                    startCamera(newCamId);
                  }}
                  className="w-full min-h-[40px] bg-gray-900 sm:bg-white text-amber-300 sm:text-gray-800 text-xs font-medium rounded-xl border border-gray-700 sm:border-gray-300 px-3 py-1.5 focus:outline-none truncate"
                >
                  <option value="environment">Ana Arka Kamera (Önerilen)</option>
                  <option value="user">Ön Kamera</option>
                  {availableCameras.map((cam, idx) => {
                    if (cam.id === 'environment' || cam.id === 'user') return null;
                    return (
                      <option key={cam.id} value={cam.id}>
                        {cam.label || `Ek Kamera ${idx + 1}`}
                      </option>
                    );
                  })}
                </select>
              )}

              <div className="grid grid-cols-4 sm:flex sm:items-center sm:justify-between gap-2">
                {/* Mobile switch to Manual */}
                <button
                  type="button"
                  onClick={() => {
                    stopCamera();
                    setInputSource('USB_KEYBOARD');
                  }}
                  className="sm:hidden min-h-[44px] px-2 bg-gray-900 hover:bg-gray-800 text-gray-200 text-[11px] font-semibold rounded-xl border border-gray-700 flex flex-col items-center justify-center gap-0.5"
                >
                  <Keyboard className="w-4 h-4 text-amber-400" />
                  <span>Manuel</span>
                </button>

                <label className="min-h-[44px] cursor-pointer px-2 sm:px-3.5 bg-emerald-700 hover:bg-emerald-600 text-white text-[11px] sm:text-xs font-bold rounded-xl transition flex flex-col sm:flex-row items-center justify-center gap-0.5 sm:gap-1.5">
                  <Camera className="w-4 h-4" />
                  <span>Fotoğraf</span>
                  <input
                    type="file"
                    accept="image/*"
                    capture="environment"
                    onChange={handlePhotoUpload}
                    className="hidden"
                  />
                </label>

                <label className="min-h-[44px] cursor-pointer px-2 sm:px-3.5 bg-gray-900 sm:bg-white hover:bg-gray-800 sm:hover:bg-gray-100 text-amber-300 sm:text-gray-800 text-[11px] sm:text-xs font-semibold rounded-xl border border-gray-700 sm:border-gray-300 transition flex flex-col sm:flex-row items-center justify-center gap-0.5 sm:gap-1.5">
                  <Upload className="w-4 h-4" />
                  <span>Galeri</span>
                  <input
                    type="file"
                    accept="image/*"
                    onChange={handlePhotoUpload}
                    className="hidden"
                  />
                </label>

                <button
                  type="button"
                  onClick={toggleCamera}
                  className={`min-h-[44px] px-2 sm:px-3.5 rounded-xl text-[11px] sm:text-xs font-bold transition flex flex-col sm:flex-row items-center justify-center gap-0.5 sm:gap-1.5 sm:ml-auto ${
                    isCameraActive
                      ? 'bg-rose-600 hover:bg-rose-700 text-white'
                      : 'bg-amber-500 hover:bg-amber-400 text-gray-950'
                  }`}
                >
                  {isCameraActive ? (
                    <>
                      <CameraOff className="w-4 h-4" />
                      <span>Durdur</span>
                    </>
                  ) : (
                    <>
                      <Camera className="w-4 h-4" />
                      <span>Başlat</span>
                    </>
                  )}
                </button>
              </div>
            </div>

            {/* Desktop Results Below Camera */}
            <div className="hidden sm:block mt-4">
              {pendingSharedChoice ? renderSharedChoicePanel(false) : null}
              {renderNotFoundPanel(false)}
              {!pendingSharedChoice && renderLastScanCard(false)}
            </div>
          </div>
        ) : (
          /* USB / Manual Input View */
          <div className="flex-1 overflow-y-auto p-4 sm:p-5 bg-white">
            <div className="bg-amber-50/50 border border-amber-200 rounded-2xl p-4 mb-4">
              <form onSubmit={handleFormSubmit} className="flex flex-col sm:flex-row gap-2">
                <div className="relative flex-1">
                  <Barcode className="w-5 h-5 absolute left-3.5 top-1/2 -translate-y-1/2 text-gray-400 pointer-events-none" />
                  <input
                    ref={inputRef}
                    type="text"
                    value={manualBarcode}
                    onChange={(e) => setManualBarcode(e.target.value)}
                    placeholder="Barkod okutun veya yazıp Enter'a basın..."
                    className="w-full min-h-[46px] pl-11 pr-4 py-2.5 rounded-xl border border-amber-400 focus:border-amber-600 focus:outline-none text-base font-mono bg-white text-gray-900"
                    autoFocus
                  />
                </div>

                {scanMode === 'SET' && (
                  <input
                    type="number"
                    min="0"
                    value={targetSetQty}
                    onChange={(e) => {
                      setTargetSetQty(e.target.value);
                      setScanWarning(null);
                    }}
                    placeholder="Hedef Adet"
                    className="w-full sm:w-32 min-h-[46px] px-3 py-2.5 rounded-xl border border-purple-400 focus:border-purple-600 focus:outline-none text-base font-mono bg-white text-gray-900 font-bold"
                  />
                )}

                <button
                  type="submit"
                  className="min-h-[46px] px-5 py-2.5 bg-amber-500 hover:bg-amber-400 text-gray-950 font-extrabold text-sm rounded-xl transition whitespace-nowrap shrink-0"
                >
                  Okut & İşle
                </button>
              </form>
              <p className="text-xs text-gray-500 mt-2">
                Lazer okuyucular otomatik Enter gönderir. Barkod numarasını elle girip onaylayabilirsiniz.
              </p>
            </div>

            {pendingSharedChoice ? renderSharedChoicePanel(false) : null}
            {renderNotFoundPanel(false)}
            {!pendingSharedChoice && renderLastScanCard(false)}

            {/* Session Scan History List */}
            {sessionScans.length > 0 && (
              <div className="mt-4">
                <div className="flex items-center justify-between text-xs font-semibold text-gray-500 mb-2">
                  <span>BU OTURUMDAKİ İŞLEMLER ({sessionScans.length})</span>
                  <button
                    type="button"
                    onClick={() => {
                      setSessionScans([]);
                      setLastScan(null);
                    }}
                    className="text-amber-700 hover:text-amber-800 font-bold"
                  >
                    Temizle
                  </button>
                </div>
                <div className="space-y-1.5 max-h-56 overflow-y-auto">
                  {sessionScans.map((item) => {
                    const shared = sharedBarcodeMap.get(normalizeBarcode(item.pkg.barcode));
                    const isShared = Boolean(shared && shared.productCount > 1);
                    return (
                      <div
                        key={item.id}
                        className="flex items-center justify-between gap-2 p-2.5 rounded-xl bg-gray-50 border border-gray-200 text-xs"
                      >
                        <div className="min-w-0 truncate flex items-center gap-1.5">
                          <span className="font-bold text-gray-900 truncate">
                            {item.product.name}
                          </span>
                          <span className="text-gray-500 shrink-0">· {item.pkg.name}</span>
                        </div>
                        <div className="flex items-center gap-2 shrink-0 tabular-nums font-mono">
                          <span className="hidden sm:inline text-gray-400">{item.pkg.barcode}</span>
                          <span className="font-bold text-gray-900">
                            {item.oldQty} → {item.newQty}
                          </span>
                          {isShared && (
                            <button
                              type="button"
                              onClick={() => openReassignPickerForScan(item)}
                              className="px-2 py-1 rounded-lg bg-amber-100 hover:bg-amber-200 text-amber-950 border border-amber-300 font-sans font-bold text-[10px] transition flex items-center gap-1"
                              title="Yanlış ürün seçtiyseniz değiştirin"
                            >
                              <ArrowLeftRight className="w-3 h-3" />
                              <span>Değiştir</span>
                            </button>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
};
