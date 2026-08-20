import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  BrowserMultiFormatReader,
  type IScannerControls,
} from "@zxing/browser";
import { type Result } from "@zxing/library";
import "./App.css";

type Capture = {
  id: string;
  text: string;
  format: string;
  source: "camera" | "image";
  scannedAt: string;
};

function humanFormat(result: Result): string {
  // BarcodeFormat enum value -> readable name.
  const fmt = result.getBarcodeFormat();
  return String(fmt).replace(/_/g, " ");
}

export default function App() {
  const videoRef = useRef<HTMLVideoElement>(null);
  const controlsRef = useRef<IScannerControls | null>(null);
  const readerRef = useRef<BrowserMultiFormatReader | null>(null);

  const [captures, setCaptures] = useState<Capture[]>([]);
  const [isScanning, setIsScanning] = useState(false);
  const [status, setStatus] = useState<string>("Ready to scan.");
  const [error, setError] = useState<string | null>(null);

  if (readerRef.current === null) {
    readerRef.current = new BrowserMultiFormatReader();
  }

  const addCapture = useCallback(
    (result: Result, source: Capture["source"]) => {
      const text = result.getText();
      setCaptures((prev) => {
        // Avoid logging the same code repeatedly in a row.
        if (prev[0]?.text === text && prev[0]?.source === source) {
          return prev;
        }
        const entry: Capture = {
          id: `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
          text,
          format: humanFormat(result),
          source,
          scannedAt: new Date().toLocaleTimeString(),
        };
        return [entry, ...prev];
      });
    },
    [],
  );

  const stopCamera = useCallback(() => {
    controlsRef.current?.stop();
    controlsRef.current = null;
    setIsScanning(false);
    setStatus("Camera stopped.");
  }, []);

  const startCamera = useCallback(async () => {
    setError(null);
    setStatus("Requesting camera…");
    try {
      const reader = readerRef.current!;
      const controls = await reader.decodeFromVideoDevice(
        undefined,
        videoRef.current!,
        (result) => {
          if (result) {
            addCapture(result, "camera");
            setStatus(`Scanned: ${result.getText()}`);
          }
        },
      );
      controlsRef.current = controls;
      setIsScanning(true);
      setStatus("Scanning… point the camera at a barcode.");
    } catch (err) {
      const message = err instanceof Error ? err.message : String(err);
      setError(`Could not start camera: ${message}`);
      setStatus("Camera unavailable — use image upload instead.");
      setIsScanning(false);
    }
  }, [addCapture]);

  const scanFile = useCallback(
    async (file: File) => {
      setError(null);
      setStatus(`Decoding ${file.name}…`);
      const url = URL.createObjectURL(file);
      try {
        const reader = readerRef.current!;
        const result = await reader.decodeFromImageUrl(url);
        addCapture(result, "image");
        setStatus(`Scanned from image: ${result.getText()}`);
      } catch {
        setError(`No barcode found in ${file.name}.`);
        setStatus("No barcode detected in the uploaded image.");
      } finally {
        URL.revokeObjectURL(url);
      }
    },
    [addCapture],
  );

  const onFileChange = useCallback(
    (e: React.ChangeEvent<HTMLInputElement>) => {
      const file = e.target.files?.[0];
      if (file) void scanFile(file);
      e.target.value = "";
    },
    [scanFile],
  );

  const clearCaptures = useCallback(() => setCaptures([]), []);

  useEffect(() => {
    return () => {
      controlsRef.current?.stop();
    };
  }, []);

  const count = captures.length;
  const summary = useMemo(
    () => (count === 0 ? "No products captured yet" : `${count} captured`),
    [count],
  );

  return (
    <div className="app">
      <header className="app__header">
        <div className="brand">
          <span className="brand__mark" aria-hidden="true" />
          <div>
            <h1>Arva Tailor</h1>
            <p>Barcode scanning for seamless product identification.</p>
          </div>
        </div>
      </header>

      <main className="layout">
        <section className="panel scanner">
          <h2>Scanner</h2>
          <div className="video-wrap">
            <video ref={videoRef} className="video" muted playsInline />
            {!isScanning && <div className="video__overlay">Camera off</div>}
            <div className="scan-line" data-active={isScanning} />
          </div>

          <div className="controls">
            {!isScanning ? (
              <button className="btn btn--primary" onClick={startCamera}>
                Start camera
              </button>
            ) : (
              <button className="btn btn--danger" onClick={stopCamera}>
                Stop camera
              </button>
            )}

            <label className="btn btn--ghost">
              Upload barcode image
              <input
                type="file"
                accept="image/*"
                onChange={onFileChange}
                hidden
              />
            </label>
          </div>

          <p className="status" role="status">
            {status}
          </p>
          {error && <p className="error">{error}</p>}
        </section>

        <section className="panel results">
          <div className="results__head">
            <h2>Captured products</h2>
            <span className="badge">{summary}</span>
          </div>

          {count === 0 ? (
            <p className="empty">
              Scan a barcode with the camera or upload an image to capture
              product data.
            </p>
          ) : (
            <>
              <ul className="capture-list">
                {captures.map((c) => (
                  <li key={c.id} className="capture">
                    <div className="capture__code" title={c.text}>
                      {c.text}
                    </div>
                    <div className="capture__meta">
                      <span className="tag">{c.format}</span>
                      <span className="tag tag--muted">{c.source}</span>
                      <span className="capture__time">{c.scannedAt}</span>
                    </div>
                  </li>
                ))}
              </ul>
              <button className="btn btn--ghost btn--sm" onClick={clearCaptures}>
                Clear list
              </button>
            </>
          )}
        </section>
      </main>
    </div>
  );
}
