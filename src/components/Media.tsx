import { useEffect, useRef, useState } from 'react';
import { CircleAlert, LoaderCircle, Minus, Play, Plus } from 'lucide-react';
import type { PDFDocumentProxy, RenderTask } from 'pdfjs-dist';
import type { LibFile } from '../types';
import { useVisible } from '../hooks/useVisible';
import { duration } from '../lib/fileTypes';
import { readPdf, readText, useFileUrl } from '../lib/reader';
import { FileIcon, IconButton } from './Common';

export function Artwork({ file, fallback }: { file: LibFile; fallback: React.ReactNode }) {
  const { src, failed, onError } = useFileUrl(file);
  if (!src || failed) return <>{fallback}</>;
  return <img loading="lazy" draggable={false} alt="" src={src} onError={onError} onContextMenu={e => e.preventDefault()} />;
}

function DocumentIcon({ file }: { file: LibFile }) {
  return <span className="generic-art">
    <FileIcon file={file} size={40}/>
    <span>{file.extension.slice(0, 10).toUpperCase()}</span>
  </span>;
}

export function WaveArt() {
  return <span className="wave-art" aria-hidden="true">
    <svg viewBox="0 0 294 100" fill="none" preserveAspectRatio="none">
      {Array.from({ length: 73 }, (_, i) => {
        const p = i / 72;
        const h = 2 + Math.sin(Math.PI * p) * (6 + Math.abs(Math.cos(p * 8.6)) * 34) * (.48 + .52 * Math.sin(i * 73) ** 2);
        return <path key={i} d={`M${i * 4 + 3} ${50 - h}v${2 * h}`} stroke="currentColor" strokeWidth="2.6" strokeLinecap="round"/>;
      })}
    </svg>
  </span>;
}

function ClipArt({ file }: { file: LibFile }) {
  const { src, failed, onError } = useFileUrl(file);
  const [time, setTime] = useState('');
  if (failed) return <DocumentIcon file={file}/>;
  const meta = (media: HTMLMediaElement) => {
    if (!Number.isFinite(media.duration)) return;
    setTime(duration(media.duration));
    if (file.kind === 'video' && media.duration > 0) media.currentTime = Math.min(.5, media.duration / 3);
  };
  return <>
    {file.kind === 'video' ? <>
      {src && <video src={src} playsInline muted preload="metadata" disablePictureInPicture disableRemotePlayback
        onLoadedMetadata={e => meta(e.currentTarget)} onError={onError} aria-hidden="true"/>}
      <span className="clip-play"><Play size={19} strokeWidth={1} fill="currentColor"/></span>
    </> : <>
      <WaveArt/>
      {src && <audio src={src} preload="metadata" onLoadedMetadata={e => meta(e.currentTarget)} onError={onError}/>}
    </>}
    {time && <span className="clip-time">{time}</span>}
  </>;
}

async function paintPage(doc: PDFDocumentProxy, pageNumber: number, canvas: HTMLCanvasElement, width: number, signal: AbortSignal) {
  const page = await doc.getPage(pageNumber);
  if (signal.aborted) return;
  const normal = page.getViewport({ scale: 1 });
  const viewport = page.getViewport({ scale: Math.min(width / normal.width, 4096 / normal.height) });
  canvas.width = Math.ceil(viewport.width);
  canvas.height = Math.ceil(viewport.height);
  const render: RenderTask = page.render({ canvasContext: canvas.getContext('2d')!, viewport });
  const cancel = () => render.cancel();
  signal.addEventListener('abort', cancel);
  try { await render.promise; }
  finally { signal.removeEventListener('abort', cancel); }
}

function PdfThumb({ file }: { file: LibFile }) {
  const ref = useRef<HTMLCanvasElement>(null);
  const [ready, setReady] = useState(false);
  useEffect(() => {
    setReady(false);
    if (file.size > 8 * 1024 ** 2) return;
    const job = new AbortController();
    readPdf(file, job.signal).then(async doc => {
      if (!ref.current || job.signal.aborted) return;
      await paintPage(doc, 1, ref.current, 680, job.signal);
      if (!job.signal.aborted) setReady(true);
    }).catch(() => {}).finally(() => job.abort());
    return () => job.abort();
  }, [file]);
  return <>{!ready && <DocumentIcon file={file}/>}<canvas ref={ref} className={ready ? '' : 'invisible'} aria-hidden="true"/></>;
}

export function Thumbnail({ file }: { file: LibFile }) {
  const { ref, visible } = useVisible<HTMLSpanElement>();
  return <span ref={ref} className={`thumbnail media-${file.kind}`} onContextMenu={e => e.preventDefault()}>
    {visible && (file.kind === 'image' ? <Artwork file={file} fallback={<DocumentIcon file={file}/>}/> :
      file.kind === 'audio' || file.kind === 'video' ? <ClipArt file={file}/> :
      file.kind === 'pdf' ? <PdfThumb file={file}/> : <DocumentIcon file={file}/>)}
  </span>;
}

export function Loading() {
  return <div className="loading" role="status"><LoaderCircle size={24} className="animate-spin"/>Cargando...</div>;
}

export function Unavailable({ children }: { children: React.ReactNode }) {
  return <div className="unavailable" role="status">
    <CircleAlert size={32}/><h3>Vista previa no disponible</h3><p>{children}</p>
  </div>;
}

function PdfPage({ doc, number, zoom }: { doc: PDFDocumentProxy; number: number; zoom: number }) {
  const { ref, visible } = useVisible<HTMLDivElement>('650px');
  const canvas = useRef<HTMLCanvasElement>(null);
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    if (!visible || !canvas.current) return;
    const job = new AbortController();
    void paintPage(doc, number, canvas.current, Math.max(1100, 14 * zoom), job.signal)
      .catch(() => { if (!job.signal.aborted) setFailed(true); });
    return () => job.abort();
  }, [doc, number, zoom, visible]);
  return <div className="pdf-page" ref={ref}>
    {failed ? <p>No se pudo mostrar la página {number}.</p> : <canvas ref={canvas} aria-label={`Página ${number}`}/>}
    <span>{number} / {doc.numPages}</span>
  </div>;
}

export function DocumentViewer({ file }: { file: LibFile }) {
  const [content, setContent] = useState<PDFDocumentProxy | string | null>(null);
  const [error, setError] = useState('');
  const [zoom, setZoom] = useState(100);
  useEffect(() => {
    const job = new AbortController();
    const reader = file.kind === 'pdf' ? readPdf : readText;
    reader(file, job.signal).then(result => { if (!job.signal.aborted) setContent(result); })
      .catch(e => {
        if (!job.signal.aborted) setError(e instanceof Error ? e.message : 'No se pudo leer el archivo.');
      });
    return () => job.abort();
  }, [file]);
  if (error) return <Unavailable>{error}</Unavailable>;
  if (content === null) return <Loading/>;
  if (typeof content === 'string') return <div className="text-document">
    {file.kind === 'office' && <p>Vista de texto sin formato</p>}
    <pre>{content || 'Este archivo está vacío.'}</pre>
  </div>;
  return <div className="pdf-reader">
    <div className="zoom-bar">
      <IconButton label="Reducir" disabled={zoom <= 40} onClick={() => setZoom(n => n - 20)}><Minus size={16}/></IconButton>
      <button className="zoom-reset" title="Restablecer zoom" onClick={() => setZoom(100)}>{zoom}%</button>
      <IconButton label="Ampliar" disabled={zoom >= 240} onClick={() => setZoom(n => n + 20)}><Plus size={16}/></IconButton>
    </div>
    <div className="pdf-scroll" tabIndex={0}>
      <div className="pdf-book" style={{ width: `${zoom}%` }}>
        {Array.from({ length: content.numPages }, (_, i) => <PdfPage key={i} doc={content} number={i + 1} zoom={zoom}/>)}
      </div>
    </div>
  </div>;
}