import { useId, useLayoutEffect, useRef, useState } from 'react';
import type { ButtonHTMLAttributes, ReactNode } from 'react';
import { createPortal } from 'react-dom';
import {
  Archive, File, FileCode2, FileSpreadsheet, FileText, FileType, Folder, Image, Music2,
  PlaySquare, Presentation, ShieldAlert, X,
} from 'lucide-react';
import type { Item, LibFile } from '../types';

export function Logo() {
  const id = useId();
  return <svg width="36" height="36" viewBox="0 0 40 40" fill="none" aria-hidden="true">
    <defs>
      <linearGradient id={id} x1="5" y1="3" x2="30" y2="21" gradientUnits="userSpaceOnUse">
        <stop stopColor="var(--logo-light)"/><stop offset="1" stopColor="var(--accent)"/>
      </linearGradient>
    </defs>
    <path d="M2 22.5 20 31l18-8.5v5.2a2.4 2.4 0 0 1-1.4 2.2l-15.4 7.5a2.8 2.8 0 0 1-2.4 0L3.4 29.9A2.4 2.4 0 0 1 2 27.7Z" fill="var(--logo-deep)"/>
    <path d="M2 13.8 20 22.5l18-8.7v5.1a2.5 2.5 0 0 1-1.4 2.3L21.2 28.5a2.8 2.8 0 0 1-2.4 0L3.4 21.2A2.5 2.5 0 0 1 2 19Z" fill="var(--accent)"/>
    <path d="m3.2 8.8 15-7.1a4.2 4.2 0 0 1 3.6 0l15 7.1a1.8 1.8 0 0 1 0 3.3l-15 7.2a4.2 4.2 0 0 1-3.6 0l-15-7.2a1.8 1.8 0 0 1 0-3.3Z" fill={`url(#${id})`}/>
    <path d="m20 22.5 18-8.7v5.1a2.5 2.5 0 0 1-1.4 2.3L21.2 28.5l-1.2.3Zm0 8.5 18-8.5v5.2a2.4 2.4 0 0 1-1.4 2.2l-15.4 7.5-1.2.3Z" fill="#25145d" opacity=".25"/>
  </svg>;
}

const folderTones = [
  ['#639fff', '#89c4ff', '#3474fa'], ['#42c6a1', '#7de6c7', '#19b58d'],
  ['#ac81fa', '#c5a3ff', '#8850f3'], ['#f9b251', '#ffda8c', '#f99a31'],
  ['#f483af', '#ff9fc6', '#ee528e'], ['#55c4ef', '#97e2ff', '#26a8ee'],
  ['#fb826e', '#ffb295', '#ff6248'], ['#8587fb', '#acb0ff', '#5f60eb'],
];

export function FolderIcon({ color, large = false }: { color: number; large?: boolean }) {
  const id = useId().replace(/:/g, '');
  const [tone, top, bottom] = folderTones[color];
  if (!large) return <Folder className="side-folder" size={18} strokeWidth={1.4} fill={tone} color={tone} aria-hidden="true"/>;
  return <svg viewBox="0 0 64 54" className="folder-illustration" fill="none" aria-hidden="true">
    <defs>
      <linearGradient id={id + 'f'} x1="36" y1="14" x2="31" y2="50" gradientUnits="userSpaceOnUse">
        <stop stopColor={top}/><stop offset=".4" stopColor={tone}/><stop offset="1" stopColor={bottom}/>
      </linearGradient>
      <linearGradient id={id + 's'} x1="9" y1="13" x2="55" y2="52" gradientUnits="userSpaceOnUse">
        <stop stopColor="white" stopOpacity=".5"/><stop offset=".8" stopColor="white" stopOpacity=".03"/>
      </linearGradient>
    </defs>
    <path d="M3 10a6 6 0 0 1 6-6h14c2 0 3.3.6 4.7 1.9l4.5 4H54a6 6 0 0 1 6 6V44a6 6 0 0 1-6 6H9a6 6 0 0 1-6-6Z" fill={bottom}/>
    <path d="M3.5 18v-8A5.5 5.5 0 0 1 9 4.5h14c2 0 3.2.5 4.4 1.8l4.5 4H54" stroke="white" strokeOpacity=".33"/>
    <rect x="8" y="12" width="46" height="24" rx="3.5" fill={top}/>
    <rect x="8" y="15" width="47" height="23" rx="3.5" fill="#fff" fillOpacity=".93" transform="rotate(-3 8 15)"/>
    <path d="M2 23a5 5 0 0 1 5-5h17c2 0 3.4-.4 5-1.5l3-2a8 8 0 0 1 4.6-1.5H56a5 5 0 0 1 5 6l-2 25.5a6 6 0 0 1-6 5.5H10a6 6 0 0 1-6-5.5Z" fill="#100032" opacity=".12"/>
    <path d="M2.5 25a5 5 0 0 1 5-5h17c2 0 3.4-.4 5-1.5l3.2-2.2a8 8 0 0 1 4.5-1.3h19.7a5 5 0 0 1 5 5.5l-2.3 24a6 6 0 0 1-6 5.5H10.5a6 6 0 0 1-6-5.5Z" fill={`url(#${id}f)`} stroke={`url(#${id}s)`}/>
  </svg>;
}

export function FileIcon({ file, size = 16 }: { file: LibFile; size?: number }) {
  const Icon = ({
    video: PlaySquare, image: Image, audio: Music2, pdf: FileText, text: FileType,
    office: file.extension.startsWith('x') ? FileSpreadsheet : file.extension.startsWith('p') ? Presentation : FileText,
    archive: Archive, executable: ShieldAlert, other: File,
  })[file.kind] ?? FileCode2;
  return <Icon className={`file-glyph glyph-${file.kind}`} size={size} strokeWidth={1.9} aria-hidden="true"/>;
}

export function ItemIcon({ item }: { item: Item }) {
  return item.kind === 'folder' ? <FolderIcon color={item.color}/> : <FileIcon file={item}/>;
}

export function IconButton({ label, className = '', children, ...props }: ButtonHTMLAttributes<HTMLButtonElement> & { label: string }) {
  return <button type="button" title={label} aria-label={label} className={'icon-btn ' + className} {...props}>{children}</button>;
}

interface MenuProps {
  label: string;
  trigger: ReactNode;
  className?: string;
  children: ReactNode;
}

export function Menu({ label, trigger, className = '', children }: MenuProps) {
  const [open, setOpen] = useState(false);
  const button = useRef<HTMLButtonElement>(null);
  const popup = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    if (!open || !button.current || !popup.current) return;
    const rect = button.current.getBoundingClientRect();
    const { offsetWidth: width, offsetHeight: height } = popup.current;
    const left = Math.max(10, Math.min(rect.right - width, innerWidth - width - 10));
    const top = rect.bottom + height + 10 < innerHeight ? rect.bottom + 6 : Math.max(8, rect.top - height - 6);
    Object.assign(popup.current.style, { top: `${top}px`, left: `${left}px` });
    const away = (e: Event) => {
      if (e.target instanceof Node && (popup.current?.contains(e.target) || button.current?.contains(e.target))) return;
      if (e.type === 'scroll' && e.target instanceof Node && !e.target.contains(button.current)) return;
      setOpen(false);
    };
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') { setOpen(false); button.current?.focus(); }
      if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
        e.preventDefault();
        const choices = Array.from(popup.current?.querySelectorAll('button') ?? []);
        const i = choices.indexOf(document.activeElement as HTMLButtonElement);
        choices[(i + (e.key === 'ArrowDown' ? 1 : -1) + choices.length) % choices.length]?.focus();
      }
    };
    document.addEventListener('pointerdown', away);
    document.addEventListener('focusin', away);
    document.addEventListener('keydown', handleKey);
    window.addEventListener('resize', away);
    document.addEventListener('scroll', away, true);
    return () => {
      document.removeEventListener('pointerdown', away);
      document.removeEventListener('focusin', away);
      document.removeEventListener('keydown', handleKey);
      window.removeEventListener('resize', away);
      document.removeEventListener('scroll', away, true);
    };
  }, [open]);
  return <>
    <button ref={button} type="button" title={label} aria-label={label} aria-expanded={open} aria-haspopup="true"
      className={className} onClick={() => setOpen(o => !o)}>{trigger}</button>
    {open && createPortal(<div role="group" aria-label={label} ref={popup} className="popover" onClick={() => setOpen(false)}>{children}</div>, document.body)}
  </>;
}

export function Modal({ title, onClose, className = '', children }: {
  title: string; onClose: () => void; className?: string; children: ReactNode;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  useLayoutEffect(() => {
    const doc = ref.current!;
    doc.showModal();
    return () => doc.close();
  }, []);
  return <dialog className={`modal ${className}`} ref={ref} aria-label={title}
    onClick={e => { if (e.target === ref.current) onClose(); }}
    onCancel={e => { e.preventDefault(); onClose(); }}>
    <div className="modal-inner">{children}</div>
  </dialog>;
}

export function ModalHeader({ title, icon, onClose, busy }: { title: string; icon: ReactNode; onClose: () => void; busy?: boolean }) {
  return <header className="modal-header">
    {icon}<h2 className="truncate flex-1">{title}</h2>
    <IconButton label="Cerrar" onClick={onClose} disabled={busy}><X size={20}/></IconButton>
  </header>;
}