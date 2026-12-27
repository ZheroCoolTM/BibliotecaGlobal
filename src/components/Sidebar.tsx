import { useEffect, useRef, useState } from 'react';
import {
  ChevronRight, ChevronsDownUp, ChevronsUpDown, CircleHelp, Clock3, FolderOpen, GitFork,
  HardDrive, LayoutGrid, NotebookText, PanelLeftClose, Settings, Star, X,
} from 'lucide-react';
import type { Explorer } from '../hooks/useExplorer';
import type { CatalogModel } from '../hooks/useLibrary';
import type { Item, LibDir, Library, LocationState } from '../types';
import { fileCountLabel, formatBytes } from '../lib/fileTypes';
import { parentPath } from '../lib/tree';
import { FileIcon, FolderIcon, IconButton, Logo } from './Common';

interface Props {
  lib: Library;
  catalog: CatalogModel;
  explorer: Explorer;
  onOpen: (item: Item) => void;
  onCollapse: () => void;
  onDismiss: () => void;
  onConfig: () => void;
  onHelp: () => void;
  onSource: () => void;
}

interface NodeProps {
  folder: LibDir;
  current: string;
  expanded: Set<string>;
  onToggle: (path: string, force?: boolean) => void;
  onOpen: (item: Item) => void;
}

function Node({ folder, current, expanded, onToggle, onOpen }: NodeProps) {
  const [visibleFiles, setVisibleFiles] = useState(60);
  const active = current === folder.path;
  const open = expanded.has(folder.path);
  const hasItems = !!(folder.files.length || folder.folders.length);
  return <li>
    <div className={`tree-row ${active ? 'is-active' : ''}`}>
      {hasItems ? <button className="tree-expand" title={open ? 'Contraer' : 'Expandir'}
        aria-label={`${open ? 'Contraer' : 'Expandir'} ${folder.name}`} aria-expanded={open} onClick={() => onToggle(folder.path)}>
        <ChevronRight size={15} strokeWidth={2}/>
      </button> : <span className="tree-expand"/>}
      <button className="tree-label" aria-current={active ? 'location' : undefined} title={folder.name}
        onClick={() => { if (hasItems) onToggle(folder.path, true); onOpen(folder); }}>
        <FolderIcon color={folder.color}/><span className="truncate">{folder.name}</span>
      </button>
    </div>
    {open && hasItems && <ul className="tree-children">
      {folder.folders.map(d => <Node key={d.path} folder={d} current={current} expanded={expanded} onToggle={onToggle} onOpen={onOpen}/>)}
      {folder.files.slice(0, visibleFiles).map(f => <li key={f.path}>
        <button className="tree-label tree-file" title={f.name} onClick={() => onOpen(f)}><FileIcon file={f}/><span className="truncate">{f.name}</span></button>
      </li>)}
      {folder.files.length > visibleFiles && <li>
        <button className="tree-label tree-file" onClick={() => setVisibleFiles(n => n + 60)}>Ver más archivos</button>
      </li>}
    </ul>}
  </li>;
}

const navigation = [
  { id: 'library', label: 'Mi biblioteca', icon: LayoutGrid },
  { id: 'recent', label: 'Recientes', icon: Clock3 },
  { id: 'favorites', label: 'Favoritos', icon: Star },
  { id: 'updates', label: 'Actualizaciones', icon: NotebookText },
] as const;

export default function Sidebar({ lib, catalog, explorer, onOpen, onCollapse, onDismiss, onConfig, onHelp, onSource }: Props) {
  const { current, go } = explorer;
  const [expanded, setExpanded] = useState<Set<string>>(() => new Set());
  const scroll = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!current.path) return;
    setExpanded(prev => {
      const next = new Set(prev);
      for (let path = parentPath(current.path); path; path = parentPath(path)) next.add(path);
      return next;
    });
    const frame = requestAnimationFrame(() => scroll.current?.querySelector('[aria-current="location"]')?.scrollIntoView({ block: 'nearest' }));
    return () => cancelAnimationFrame(frame);
  }, [current.path]);

  function toggle(path: string, force?: boolean) {
    setExpanded(prev => {
      const next = new Set(prev);
      if (force || !next.has(path)) next.add(path);
      else next.delete(path);
      return next;
    });
  }
  function navigate(section: LocationState['section']) {
    go('', section);
    onDismiss();
  }
  const remote = lib.source === 'github';
  return <aside className="sidebar" aria-label="Explorador lateral">
    <div className="brand-row">
      <button className="brand" onClick={() => navigate('library')}><Logo/><span>Biblioteca Global</span></button>
      <IconButton label="Contraer panel lateral" className="collapse-desktop" onClick={onCollapse}><PanelLeftClose size={18}/></IconButton>
      <IconButton label="Cerrar panel lateral" className="close-mobile" onClick={onDismiss}><X size={20}/></IconButton>
    </div>
    <div className="side-scroll" ref={scroll}>
      <nav aria-label="Navegación principal" className="main-nav">
        {navigation.map(({ id, label, icon: Icon }) => <button key={id} className="nav-link"
          aria-current={current.section === id && !current.path ? 'page' : undefined} onClick={() => navigate(id)}>
          <Icon size={19}/>{label}
        </button>)}
      </nav>
      <nav className="tree" aria-label="Carpetas">
        <div className="tree-heading">
          <h2>Carpetas</h2>
          <IconButton label={expanded.size ? 'Contraer todas las carpetas' : 'Expandir todas las carpetas'}
            disabled={!lib.root.folders.length}
            onClick={() => setExpanded(expanded.size ? new Set() : new Set(Array.from(lib.items.values()).filter(d => d.path && d.kind === 'folder').map(d => d.path)))}>
            {expanded.size ? <ChevronsDownUp size={16}/> : <ChevronsUpDown size={16}/>}
          </IconButton>
        </div>
        <ul>{lib.root.folders.map(folder => <Node key={folder.path} folder={folder} current={current.path} expanded={expanded} onToggle={toggle} onOpen={onOpen}/>)}</ul>
        {!lib.root.folders.length && <p className="tree-muted">{catalog.busy ? 'Buscando carpetas...' : 'Sin carpetas'}</p>}
      </nav>
    </div>
    <div className="side-bottom">
      <button className="nav-link" onClick={() => { onDismiss(); void catalog.chooseFolder(); }}><FolderOpen size={18}/>Abrir carpeta local</button>
      <button className="nav-link" onClick={onConfig}><Settings size={18}/>Configuración</button>
      <button className="nav-link" onClick={onHelp}><CircleHelp size={18}/>Ayuda</button>
    </div>
    <button className="side-source" onClick={onSource} aria-label="Origen de la biblioteca" title="Origen de la biblioteca">
      <span className="source-icon">{remote ? <GitFork size={21}/> : <HardDrive size={21}/>}<i className={catalog.error ? 'has-error' : ''}/></span>
      <span className="min-w-0 flex-1"><strong className="truncate">{remote ? lib.title : lib.source === 'browser' ? 'Copia del navegador' : 'Biblioteca local'}</strong>
        <small className="truncate">{fileCountLabel(lib.root.fileCount)} <span>&middot;</span> {formatBytes(lib.root.size)}</small></span>
      <ChevronRight size={16}/>
    </button>
  </aside>;
}