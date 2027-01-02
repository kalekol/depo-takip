import {
  BrowserMultiFormatReader,
  BarcodeFormat,
  DecodeHintType,
  HTMLCanvasElementLuminanceSource,
  HybridBinarizer,
  GlobalHistogramBinarizer,
  BinaryBitmap,
} from '@zxing/library';

// Suppress ZXing's internal non-ReaderException console warnings globally
if (typeof window !== 'undefined' && console && console.warn) {
  const origWarn = console.warn;
  console.warn = function (...args: unknown[]) {
    if (
      args.length > 0 &&
      typeof args[0] === 'string' &&
      args[0].includes('MultiFormatReader: non-ReaderException')
    ) {
      return; // Silently filter out expected ZXing internal frame exception logs
    }
    origWarn.apply(console, args as [unknown, ...unknown[]]);
  };
}

// Configured ZXing Reader for fast multi-format barcode detection
const hints = new Map();
hints.set(DecodeHintType.POSSIBLE_FORMATS, [
  BarcodeFormat.EAN_13,
  BarcodeFormat.CODE_128,
  BarcodeFormat.CODE_39,
  BarcodeFormat.UPC_A,
  BarcodeFormat.EAN_8,
  BarcodeFormat.QR_CODE,
  BarcodeFormat.UPC_E,
  BarcodeFormat.CODE_93,
  BarcodeFormat.ITF,
  BarcodeFormat.CODABAR,
]);
hints.set(DecodeHintType.TRY_HARDER, false); // Fast continuous video scanning without blocking CPU

let zxingReader: BrowserMultiFormatReader | null = null;

export function getZXingReader(): BrowserMultiFormatReader {
  if (!zxingReader) {
    zxingReader = new BrowserMultiFormatReader(hints);
  }
  return zxingReader;
}

type NativeDetectorInstance = {
  detect: (src: CanvasImageSource | ImageBitmapSource) => Promise<Array<{ rawValue: string }>>;
};

let cachedNativeImageDetector: NativeDetectorInstance | null | undefined;
function getNativeImageDetector(): NativeDetectorInstance | null {
  if (cachedNativeImageDetector !== undefined) return cachedNativeImageDetector;
  if (typeof window !== 'undefined' && 'BarcodeDetector' in window) {
    try {
      const BarcodeDetectorClass = (
        window as unknown as {
          BarcodeDetector: new (opts?: unknown) => NativeDetectorInstance;
        }
      ).BarcodeDetector;
      cachedNativeImageDetector = new BarcodeDetectorClass({
        formats: [
          'code_128',
          'ean_13',
          'code_39',
          'upc_a',
          'ean_8',
          'qr_code',
          'upc_e',
          'code_93',
          'itf',
          'codabar',
        ],
      });
      return cachedNativeImageDetector;
    } catch {
      cachedNativeImageDetector = null;
      return null;
    }
  }
  cachedNativeImageDetector = null;
  return null;
}

/**
 * Scan an uploaded image file for barcodes using Native BarcodeDetector or ZXing
 */
export async function scanBarcodeFromImageFile(file: File): Promise<string> {
  const imageUrl = URL.createObjectURL(file);
  try {
    // 1. Try cached Native BarcodeDetector (Browser / Mobile GPU accelerated)
    const detector = getNativeImageDetector();
    if (detector) {
      try {
        const img = new Image();
        img.src = imageUrl;
        await img.decode();
        const detected = await detector.detect(img);
        if (detected && detected.length > 0 && detected[0].rawValue) {
          return detected[0].rawValue.trim();
        }
      } catch (e) {
        console.warn('Native BarcodeDetector image scan skipped, trying ZXing:', e);
      }
    }

    // 2. Fallback to ZXing reader
    const reader = getZXingReader();
    const result = await reader.decodeFromImageUrl(imageUrl);
    if (result && result.getText()) {
      return result.getText().trim();
    }
    throw new Error('Barkod bulunamadı');
  } finally {
    URL.revokeObjectURL(imageUrl);
  }
}

export interface CameraStreamControl {
  stream: MediaStream;
  stop: () => void;
  toggleFlash: (turnOn: boolean) => Promise<boolean>;
  hasFlash: boolean;
}

/**
 * Start direct HTML5 video stream.
 * NEVER lets any external library overwrite or stop videoElement.srcObject.
 * Decodes frames offscreen using Native BarcodeDetector & Dual-Binarizer ZXing.
 */
export async function startCameraStream(
  videoElement: HTMLVideoElement,
  onCodeScanned: (code: string) => void,
  cameraFacingMode: 'environment' | 'user' = 'environment',
  deviceId?: string
): Promise<CameraStreamControl> {
  let stream: MediaStream | null = null;

  const tryGetUserMedia = async (constraints: MediaStreamConstraints): Promise<MediaStream> => {
    return await navigator.mediaDevices.getUserMedia(constraints);
  };

  // Attempt 1: Exact Device ID if selected
  if (deviceId && deviceId !== 'environment' && deviceId !== 'user') {
    try {
      stream = await tryGetUserMedia({
        video: { deviceId: { exact: deviceId } },
        audio: false,
      });
    } catch (e) {
      try {
        stream = await tryGetUserMedia({
          video: { deviceId: deviceId },
          audio: false,
        });
      } catch (e2) {
        // Fallback
      }
    }
  }

  // Attempt 2: Facing Mode constraint
  if (!stream) {
    try {
      stream = await tryGetUserMedia({
        video: {
          facingMode: { ideal: cameraFacingMode },
          width: { ideal: 1280 },
          height: { ideal: 720 },
          frameRate: { ideal: 30 },
        },
        audio: false,
      });
    } catch (e) {
      try {
        stream = await tryGetUserMedia({
          video: { facingMode: cameraFacingMode },
          audio: false,
        });
      } catch (e2) {
        // Fallback
      }
    }
  }

  // Attempt 3: Universal fallback
  if (!stream) {
    stream = await tryGetUserMedia({
      video: true,
      audio: false,
    });
  }

  if (!stream) {
    throw new Error('Kamera akışı başlatılamadı.');
  }

  // Attach stream to HTML5 video element
  videoElement.srcObject = stream;
  videoElement.setAttribute('playsinline', 'true');
  videoElement.playsInline = true;
  videoElement.muted = true;

  // Apply continuous focus non-blockingly so stream starts immediately
  const videoTrack = stream.getVideoTracks()[0];
  if (videoTrack && videoTrack.applyConstraints) {
    Promise.resolve(
      videoTrack.applyConstraints({
        advanced: [{ focusMode: 'continuous' } as MediaTrackConstraintSet],
      })
    ).catch(() => {
      // Continuous focus constraint ignored if unsupported
    });
  }

  // Wait for video metadata to load and start playback; release stream if either fails
  try {
    await new Promise<void>((resolve) => {
      if (videoElement.readyState >= 1) {
        resolve();
      } else {
        const onMetadata = () => {
          videoElement.removeEventListener('loadedmetadata', onMetadata);
          resolve();
        };
        videoElement.addEventListener('loadedmetadata', onMetadata);
        setTimeout(resolve, 500);
      }
    });

    try {
      await videoElement.play();
    } catch {
      await new Promise((r) => setTimeout(r, 150));
      await videoElement.play();
    }
  } catch (err) {
    stream.getTracks().forEach((track) => {
      try { track.stop(); } catch { /* ignore */ }
    });
    videoElement.srcObject = null;
    throw err;
  }

  let isScanning = true;
  let isFrameProcessing = false;
  let lastScannedCode = '';
  let lastScannedTime = 0;
  let animationTimer: ReturnType<typeof setTimeout> | null = null;
  let rafId: number | null = null;
  let frameCounter = 0;

  const handleDetected = (code: string) => {
    if (!isScanning) return;
    const clean = code.trim();
    if (!clean) return;

    const now = Date.now();
    // Consecutive scan cooldown (1.1s) to prevent accidental double counts
    if (clean === lastScannedCode && now - lastScannedTime < 1100) {
      return;
    }
    lastScannedCode = clean;
    lastScannedTime = now;
    onCodeScanned(clean);
  };

  // Prepare Offscreen Canvases (Full Canvas + Cropped Region of Interest Canvas)
  const fullCanvas = document.createElement('canvas');
  const fullCtx = fullCanvas.getContext('2d', { willReadFrequently: true });

  const roiCanvas = document.createElement('canvas');
  const roiCtx = roiCanvas.getContext('2d', { willReadFrequently: true });

  // Native BarcodeDetector instance if supported in browser
  let nativeDetector: { detect: (src: CanvasImageSource) => Promise<Array<{ rawValue: string }>> } | null = null;
  if (typeof window !== 'undefined' && 'BarcodeDetector' in window) {
    try {
      const BarcodeDetectorClass = (
        window as unknown as {
          BarcodeDetector: new (opts?: unknown) => {
            detect: (src: CanvasImageSource) => Promise<Array<{ rawValue: string }>>;
          };
        }
      ).BarcodeDetector;
      nativeDetector = new BarcodeDetectorClass({
        formats: [
          'code_128',
          'ean_13',
          'code_39',
          'upc_a',
          'ean_8',
          'qr_code',
          'upc_e',
          'code_93',
          'itf',
          'codabar',
        ],
      });
    } catch (e) {
      // Native detector init ignored
    }
  }

  const reader = getZXingReader();

  // Fast ZXing decode tuned for 1D box barcodes (GlobalHistogram first, Hybrid second)
  const tryZXingDecode = (
    targetCanvas: HTMLCanvasElement,
    tryHybrid: boolean
  ): string | null => {
    try {
      const luminanceSource = new HTMLCanvasElementLuminanceSource(targetCanvas);

      // 1. GlobalHistogramBinarizer is much faster and ideal for linear 1D barcodes
      try {
        const globalBitmap = new BinaryBitmap(new GlobalHistogramBinarizer(luminanceSource));
        const res = reader.decodeBitmap(globalBitmap);
        if (res && res.getText()) {
          return res.getText();
        }
      } catch {
        // NotFound expected on empty frames
      }

      // 2. HybridBinarizer handles uneven lighting / shadows / QR codes
      if (tryHybrid) {
        try {
          const hybridBitmap = new BinaryBitmap(new HybridBinarizer(luminanceSource));
          const res = reader.decodeBitmap(hybridBitmap);
          if (res && res.getText()) {
            return res.getText();
          }
        } catch {
          // NotFound expected
        }
      }
    } catch {
      // General ZXing decode error ignored
    }
    return null;
  };

  const MAX_ZXING_WIDTH = 520;

  // Continuous Frame Processing Loop
  const processNextFrame = async () => {
    if (!isScanning) return;

    const frameStart = performance.now();

    if (
      videoElement &&
      videoElement.readyState >= 2 &&
      videoElement.videoWidth > 0 &&
      videoElement.videoHeight > 0 &&
      !isFrameProcessing
    ) {
      isFrameProcessing = true;
      frameCounter++;
      try {
        let detectedCode: string | null = null;

        // 1. Fast path: run GPU-accelerated Native BarcodeDetector directly on <video>
        if (nativeDetector) {
          try {
            const results = await nativeDetector.detect(videoElement);
            if (results && results.length > 0 && results[0].rawValue) {
              detectedCode = results[0].rawValue;
            }
          } catch {
            // Native detect error ignored
          }
        }

        // 2. ZXing engine: always run when native detector is absent (e.g. iOS Safari),
        //    or every 5th frame as a fast backup when native misses angled/glare barcodes.
        const shouldRunZXing = !detectedCode && (!nativeDetector || frameCounter % 5 === 0);
        if (shouldRunZXing) {
          const vWidth = videoElement.videoWidth;
          const vHeight = videoElement.videoHeight;

          const cropW = Math.floor(vWidth * 0.88);
          const cropH = Math.floor(vHeight * 0.44);
          const cropX = Math.floor((vWidth - cropW) / 2);
          const cropY = Math.floor((vHeight - cropH) / 2);

          const roiScale = cropW > MAX_ZXING_WIDTH ? MAX_ZXING_WIDTH / cropW : 1;
          const targetRoiW = Math.max(1, Math.round(cropW * roiScale));
          const targetRoiH = Math.max(1, Math.round(cropH * roiScale));

          if (roiCanvas.width !== targetRoiW || roiCanvas.height !== targetRoiH) {
            roiCanvas.width = targetRoiW;
            roiCanvas.height = targetRoiH;
          }

          if (roiCtx) {
            roiCtx.drawImage(
              videoElement,
              cropX,
              cropY,
              cropW,
              cropH,
              0,
              0,
              targetRoiW,
              targetRoiH
            );
            // GlobalHistogram every frame (fast 1D); HybridBinarizer every 3rd frame (shadows/QR)
            detectedCode = tryZXingDecode(roiCanvas, frameCounter % 3 === 0);
          }

          // 3. Downscaled full-frame fallback every 6th frame in case barcode is near edge
          if (!detectedCode && frameCounter % 6 === 0 && fullCtx) {
            const fullScale = vWidth > MAX_ZXING_WIDTH ? MAX_ZXING_WIDTH / vWidth : 1;
            const targetFullW = Math.max(1, Math.round(vWidth * fullScale));
            const targetFullH = Math.max(1, Math.round(vHeight * fullScale));

            if (fullCanvas.width !== targetFullW || fullCanvas.height !== targetFullH) {
              fullCanvas.width = targetFullW;
              fullCanvas.height = targetFullH;
            }
            fullCtx.drawImage(videoElement, 0, 0, vWidth, vHeight, 0, 0, targetFullW, targetFullH);
            detectedCode = tryZXingDecode(fullCanvas, true);
          }
        }

        if (detectedCode) {
          handleDetected(detectedCode);
        }
      } catch {
        // Frame extraction error ignored
      } finally {
        isFrameProcessing = false;
      }
    }

    if (isScanning) {
      const elapsed = performance.now() - frameStart;
      // Schedule immediately via rAF when frame decode was fast; only yield briefly on slow CPUs
      if (nativeDetector || elapsed < 22) {
        rafId = requestAnimationFrame(processNextFrame);
      } else {
        animationTimer = setTimeout(() => {
          if (isScanning) {
            rafId = requestAnimationFrame(processNextFrame);
          }
        }, 12);
      }
    }
  };

  // Start processing loop
  processNextFrame();

  // Flash / Torch control
  const capabilities = videoTrack ? (videoTrack.getCapabilities ? videoTrack.getCapabilities() : {}) : {};
  const hasFlash = Boolean(capabilities && (capabilities as { torch?: boolean }).torch);

  const toggleFlash = async (turnOn: boolean): Promise<boolean> => {
    if (!videoTrack || !hasFlash) return false;
    try {
      await videoTrack.applyConstraints({
        advanced: [{ torch: turnOn } as MediaTrackConstraintSet],
      });
      return true;
    } catch (e) {
      return false;
    }
  };

  const stop = () => {
    isScanning = false;
    if (animationTimer) {
      clearTimeout(animationTimer);
      animationTimer = null;
    }
    if (rafId !== null) {
      cancelAnimationFrame(rafId);
      rafId = null;
    }
    if (stream) {
      stream.getTracks().forEach((track) => {
        try { track.stop(); } catch { /* ignore */ }
      });
    }
    if (videoElement) {
      videoElement.srcObject = null;
    }
  };

  return {
    stream,
    stop,
    toggleFlash,
    hasFlash,
  };
}

/**
 * Enumerate camera devices with label and ID
 */
export async function getCameraDevices(): Promise<{ id: string; label: string }[]> {
  if (!navigator.mediaDevices || !navigator.mediaDevices.enumerateDevices) {
    return [];
  }
  try {
    const devices = await navigator.mediaDevices.enumerateDevices();
    return devices
      .filter((d) => d.kind === 'videoinput')
      .map((d, index) => ({
        id: d.deviceId,
        label: d.label || `Kamera ${index + 1}`,
      }));
  } catch (e) {
    return [];
  }
}
