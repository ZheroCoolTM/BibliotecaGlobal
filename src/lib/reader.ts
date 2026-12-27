import { useEffect, useState } from 'react';
import { gunzipSync, strFromU8, unzipSync } from 'fflate';
import type { LibFile } from '../types';
import { legacyWord } from './word';

export function useFileUrl(file: LibFile) {
  const [objectUrl, setObjectUrl] = useState('');
  const [attempt, setAttempt] = useState(0);
  useEffect(() => {
    setAttempt(0);
    if (!file.file) return;
    const url = URL.createObjectURL(file.file);
    setObjectUrl(url);
    return () => URL.revokeObjectURL(url);
  }, [file]);
  const src = attempt === 0 ? (file.file ? objectUrl : file.url) : file.fallback;
  return { src, failed: attempt > (file.fallback ? 1 : 0), onError: () => setAttempt(n => n + 1) };
}

function fromBase64(value: string) {
  const decoded = atob(value);
  return Uint8Array.from(decoded, c => c.charCodeAt(0));
}

async function readBytes(file: LibFile, maximumMB: number, signal: AbortSignal) {
  const limit = maximumMB * 1024 * 1024;
  const tooLarge = `Este archivo supera el límite de ${maximumMB} MB para la vista previa.`;
  if (file.size > limit) throw new Error(tooLarge);
  if (file.file) {
    try { return new Uint8Array(await file.file.arrayBuffer()); }
    catch { throw new Error('El archivo local ha cambiado o ya no está disponible. Vuelve a seleccionar la carpeta.'); }
  }
  if (new URL(file.url, document.baseURI).protocol === 'file:') {
    if (file.embedded) return fromBase64(file.embedded);
    throw new Error('Pulsa «Abrir carpeta local» para autorizar la lectura de este documento.');
  }
  let reason = 'No se pudo leer el archivo. Comprueba la conexión y vuelve a sincronizar.';
  for (const url of [file.url, file.fallback]) {
    if (!url) continue;
    const response = await fetch(url, { signal, credentials: 'omit' }).catch(() => null);
    if (signal.aborted) throw new DOMException('Cancelado', 'AbortError');
    if (response?.ok) {
      if (Number(response.headers.get('content-length')) > limit) throw new Error(tooLarge);
      const bytes = new Uint8Array(await response.arrayBuffer());
      if (bytes.length > limit) throw new Error(tooLarge);
      return bytes;
    }
    if (response?.status === 403) reason = 'No tienes permiso para leer este documento.';
    if (response?.status === 404) reason = 'El archivo no está disponible. Si acabas de subirlo, espera a que termine la publicación.';
  }
  throw new Error(reason);
}

// Only extract bounded, text-bearing Office XML. Never execute macros, HTML or external links.
function officeText(bytes: Uint8Array, ext: string) {
  const allowed = /^(word\/document\.xml|ppt\/slides\/slide\d+\.xml|xl\/(sharedStrings|worksheets\/sheet\d+)\.xml)$/;
  let budget = 16 * 1024 * 1024;
  const xml = unzipSync(bytes, { filter: entry => {
    if (!allowed.test(entry.name)) return false;
    budget -= entry.originalSize;
    if (budget < 0) throw new Error('El documento descomprimido es demasiado grande para la vista previa.');
    return true;
  } });
  function parse(key: string) {
    const value = strFromU8(xml[key]);
    if (/<!DOCTYPE/i.test(value)) throw new Error('El documento contiene una definición XML no compatible.');
    const doc = new DOMParser().parseFromString(value, 'application/xml');
    if (doc.getElementsByTagName('parsererror').length) throw new Error('No se pudo leer el documento.');
    return doc;
  }
  const elements = (el: Element | Document, name: string) => Array.from(el.getElementsByTagNameNS('*', name));
  const text = (el: Element) => elements(el, 't').map(t => t.textContent).join('');
  const strings = 'xl/sharedStrings.xml';
  const shared = xml[strings] ? elements(parse(strings), 'si').map(text) : [];
  const body = Object.keys(xml).filter(k => k !== strings).sort((a, b) => a.localeCompare(b, 'es', { numeric: true })).map((key, index) => {
    const doc = parse(key);
    if (ext === 'xlsx') {
      const rows = elements(doc, 'row').map(row => elements(row, 'c').map(cell => {
        const raw = elements(cell, 'v')[0]?.textContent ?? text(cell);
        return cell.getAttribute('t') === 's' ? shared[Number(raw)] : raw;
      }).join('  |  '));
      return `Hoja ${index + 1}\n${rows.join('\n')}`;
    }
    return (ext === 'pptx' ? `Diapositiva ${index + 1}\n` : '') + elements(doc, 'p').map(text).join('\n');
  }).join('\n\n').trim();
  if (!body) throw new Error('El documento no contiene texto compatible con la vista previa.');
  return body;
}

export async function readText(file: LibFile, signal: AbortSignal) {
  const bytes = await readBytes(file, file.kind === 'office' ? 16 : 4, signal);
  if (file.kind === 'office') {
    if (file.extension === 'doc' && (bytes[0] !== 0x50 || bytes[1] !== 0x4b)) return legacyWord(bytes, signal);
    try { return officeText(bytes, file.extension); }
    catch { throw new Error('Este documento no tiene texto legible, está protegido o es demasiado grande para la vista previa.'); }
  }
  const decoder = new TextDecoder(bytes[0] === 255 && bytes[1] === 254 ? 'utf-16le' : 'utf-8');
  return decoder.decode(bytes);
}

type PdfEngine = typeof import('pdfjs-dist');
let engine: Promise<PdfEngine> | undefined;

// PDF.js and its worker travel compressed inside the HTML. Blob modules also work on file://.
function pdfModule(id: string) {
  const encoded = document.getElementById(id)?.textContent;
  if (!encoded) throw new Error('Falta el visor PDF.');
  const bytes = gunzipSync(fromBase64(encoded));
  return URL.createObjectURL(new Blob([new Uint8Array(bytes)], { type: 'text/javascript' }));
}

async function loadEngine(): Promise<PdfEngine> {
  const url = pdfModule('pdfjs');
  const api = await import(/* @vite-ignore */ url) as PdfEngine;
  api.GlobalWorkerOptions.workerSrc = pdfModule('pdfworker');
  return api;
}

export async function readPdf(file: LibFile, signal: AbortSignal) {
  const data = await readBytes(file, 64, signal);
  engine ??= loadEngine();
  const api = await engine;
  if (signal.aborted) throw new DOMException('Cancelado', 'AbortError');
  const task = api.getDocument({ data, isEvalSupported: false, enableXfa: false, verbosity: 0, useSystemFonts: true });
  signal.addEventListener('abort', () => { void task.destroy(); }, { once: true });
  try { return await task.promise; }
  catch { throw new Error('No se pudo abrir el PDF. Comprueba que no esté dañado o protegido con contraseña.'); }
}