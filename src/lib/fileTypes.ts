import type { FileKind } from "../types";

const VIDEO = ["mp4", "webm", "mov", "mkv", "m4v", "ogv"];
const AUDIO = ["mp3", "wav", "ogg", "oga", "flac", "m4a", "aac", "opus"];
const IMAGE = ["jpg", "jpeg", "png", "webp", "gif", "bmp", "svg", "avif", "ico"];
const PDF = ["pdf"];
const TEXT = ["txt", "md", "markdown", "json", "xml", "csv", "log", "yml", "yaml", "html", "css", "js", "ts"];
const OFFICE = ["docx", "doc", "xlsx", "xls", "pptx", "ppt", "odt", "ods", "odp", "rtf"];
const ARCHIVE = ["zip", "rar", "7z", "tar", "gz", "iso", "bin", "dmg"];
const EXEC = ["exe", "msi", "dll", "sh", "apk", "appimage", "deb"];

export function getExtension(name: string): string {
  const i = name.lastIndexOf(".");
  if (i < 0) return "";
  return name.slice(i + 1).toLowerCase();
}

export function classifyFile(name: string, mime?: string): FileKind {
  const ext = getExtension(name);
  if (VIDEO.includes(ext)) return "video";
  if (AUDIO.includes(ext)) return "audio";
  if (IMAGE.includes(ext)) return "image";
  if (PDF.includes(ext)) return "pdf";
  if (TEXT.includes(ext)) return "text";
  if (OFFICE.includes(ext)) return "office";
  if (ARCHIVE.includes(ext)) return "archive";
  if (EXEC.includes(ext)) return "executable";
  if (mime?.startsWith("image/")) return "image";
  if (mime?.startsWith("video/")) return "video";
  if (mime?.startsWith("audio/")) return "audio";
  if (mime?.startsWith("text/")) return "text";
  if (mime === "application/pdf") return "pdf";
  return "other";
}

export function mimeFor(ext: string, kind: FileKind): string {
  const map: Record<string, string> = {
    mp4: "video/mp4", webm: "video/webm", mov: "video/quicktime", mkv: "video/x-matroska",
    mp3: "audio/mpeg", wav: "audio/wav", ogg: "audio/ogg", flac: "audio/flac",
    jpg: "image/jpeg", jpeg: "image/jpeg", png: "image/png", webp: "image/webp",
    gif: "image/gif", bmp: "image/bmp", svg: "image/svg+xml",
    pdf: "application/pdf", txt: "text/plain", md: "text/markdown", avif: "image/avif",
    doc: "application/msword", docx: "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
    xlsx: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
    pptx: "application/vnd.openxmlformats-officedocument.presentationml.presentation",
    zip: "application/zip", csv: "text/csv", m4a: "audio/mp4", opus: "audio/ogg",
  };
  return map[ext] ?? (kind === "video" ? "video/*" : kind === "audio" ? "audio/*" : kind === "image" ? "image/*" : "application/octet-stream");
}

export function kindLabel(kind: FileKind): string {
  switch (kind) {
    case "video": return "Video";
    case "audio": return "Audio";
    case "image": return "Imagen";
    case "pdf": return "PDF";
    case "text": return "Texto";
    case "office": return "Documento Office";
    case "archive": return "Archivo empaquetado";
    case "executable": return "Ejecutable";
    default: return "Archivo";
  }
}

export function formatBytes(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes < 0) return "Sin datos";
  if (bytes < 1024) return `${bytes} B`;
  const units = ["KB", "MB", "GB", "TB"];
  let v = bytes / 1024;
  let u = 0;
  while (v >= 1024 && u < units.length - 1) { v /= 1024; u++; }
  return `${v.toLocaleString("es-ES", {maximumFractionDigits: v >= 100 ? 0 : 1})} ${units[u]}`;
}

export function encodeRepoPath(path: string): string {
  return path.split("/").map((s) => encodeURIComponent(s)).join("/");
}

export function fileCountLabel(count: number) {
  return `${count} ${count === 1 ? 'archivo' : 'archivos'}`;
}

export function duration(seconds: number): string {
  const n = Math.floor(seconds);
  const pad = (value: number) => String(value).padStart(2, "0");
  return `${n >= 3600 ? Math.floor(n / 3600) + ":" : ""}${pad(Math.floor(n / 60) % 60)}:${pad(n % 60)}`;
}
