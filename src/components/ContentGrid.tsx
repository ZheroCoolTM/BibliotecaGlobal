import { useEffect, useState } from 'react';
import {
  ArrowDown, ArrowDownWideNarrow, ArrowUp, Check, ChevronDown, Clock3, Ellipsis, FolderOpen,
  FolderSearch, LayoutGrid, Info, List, ScanEye, SlidersHorizontal, Star, Trash2, FolderPlus, Upload,
} from 'lucide-react';
import { filters, type Explorer, type Filter } from '../hooks/useExplorer';
import type { Appearance } from '../hooks/useTheme';
import { useVisible } from '../hooks/useVisible';
import { fileCountLabel, formatBytes, kindLabel } from '../lib/fileTypes';
import { parentPath } from '../lib/tree';
import type { Item, LibDir, SortKey } from '../types';
import { FileIcon, FolderIcon, IconButton, Menu } from './Common';
import { Artwork, Thumbnail } from './Media';
import type { EditorRequest } from './Editor';

const sortNames = { name: 'Nombre', type: 'Tipo', size: 'Tamaño', modified: 'Fecha' };

export function ViewTools({ explorer, appearance, dates }: { explorer: Explorer; appearance: Appearance; dates: boolean }) {
  const { prefs, update } = appearance;
  const { filter, setFilter } = explorer;
  const order = prefs.sort === 'modified' && !dates ? 'name' : prefs.sort;
  return <div className="view-tools" aria-label="Opciones de vista">
    <Menu label="Filtrar por tipo" className={`filter-toggle tool-select ${filter !== 'all' ? 'selected' : ''}`}
      trigger={<><SlidersHorizontal size={16}/><span>{filter === 'all' ? 'Filtrar' : filters[filter]}</span></>}>
      {(Object.keys(filters) as Filter[]).map(key => <button key={key} onClick={() => setFilter(key)} className={key === filter ? 'chosen' : ''}>
        {filters[key]}{key === filter && <Check size={15} className="ml-auto"/>}
      </button>)}
    </Menu>
    {(explorer.current.section !== 'recent' || explorer.searching) && <Menu label="Ordenar" className="tool-select sort-toggle"
      trigger={<><ArrowDownWideNarrow size={17} style={{ transform: prefs.desc ? 'scaleY(-1)' : '' }}/><span>{sortNames[order]}</span><ChevronDown size={14}/></>}>
      {(Object.keys(sortNames) as SortKey[]).filter(key => key !== 'modified' || dates).map(key =>
        <button key={key} className={key === order ? 'chosen' : ''} onClick={() => update({ sort: key, desc: key === 'size' || key === 'modified' })}>
          {sortNames[key]}{key === order && <Check size={15} className="ml-auto"/>}
        </button>)}
      <hr/>
      <button onClick={() => update({ desc: false })} className={prefs.desc ? '' : 'chosen'}><ArrowUp size={15}/>Ascendente</button>
      <button onClick={() => update({ desc: true })} className={prefs.desc ? 'chosen' : ''}><ArrowDown size={15}/>Descendente</button>
    </Menu>}
    <div className="view-switch">
      <IconButton label="Vista de cuadrícula" aria-pressed={prefs.view === 'grid'} onClick={() => update({ view: 'grid' })}><LayoutGrid size={18}/></IconButton>
      <IconButton label="Vista de lista" aria-pressed={prefs.view === 'list'} onClick={() => update({ view: 'list' })}><List size={19}/></IconButton>
    </div>
  </div>;
}

interface Actions {
  explorer: Explorer;
  onOpen: (item: Item) => void;
  onInfo: (item: Item) => void;
  onEdit?: (request: EditorRequest) => void;
}

function FolderArt({ dir }: { dir: LibDir }) {
  const icon = <FolderIcon color={dir.color} large/>;
  return <span className="folder-art">{dir.cover ? <Artwork file={dir.cover} fallback={icon}/> : icon}</span>;
}

function ItemCard({ item, explorer, onOpen, onInfo, onEdit }: Actions & { item: Item }) {
  const favorite = explorer.favorites.includes(item.path);
  const folder = item.kind === 'folder';
  const showPath = explorer.searching || explorer.current.section !== 'library';
  const parent = parentPath(item.path);
  const tip = showPath ? item.path : item.name;
  return <li className={`item-card ${folder ? 'folder-card' : 'file-card'}`}>
    <button className="item-open" onClick={() => onOpen(item)} title={tip} aria-label={`Abrir ${item.name}`}>
      {folder ? <FolderArt dir={item}/> : <Thumbnail file={item}/>}
      <span className="item-info">
        <span className="item-name"><span className="truncate">{item.name}</span>{favorite && <Star className="starred" size={13} fill="currentColor"/>}</span>
        <span className="item-meta">
          {folder ? <span className="truncate">{fileCountLabel(item.fileCount)}</span> : <>
            <FileIcon file={item} size={14}/>
            <span className="truncate">{item.extension ? item.extension.toUpperCase() : kindLabel(item.kind)}</span>
            <span className="meta-dot"/>
            <span className="whitespace-nowrap">{formatBytes(item.size)}</span>
          </>}
        </span>
        {showPath && <span className="location-hint truncate">{parent ? parent.split('/').join(' / ') : 'Mi biblioteca'}</span>}
      </span>
    </button>
    <Menu className="more-btn icon-btn" label={`Opciones de ${item.name}`} trigger={<Ellipsis size={19}/>}>
      <button onClick={() => onOpen(item)}>{folder ? <FolderOpen size={16}/> : <ScanEye size={16}/>}Abrir</button>
      <button onClick={() => explorer.toggleFavorite(item)}><Star size={16} className={favorite ? 'starred' : ''}/>{favorite ? 'Quitar de favoritos' : 'Añadir a favoritos'}</button>
      {showPath && <button onClick={() => explorer.go(parent)}><FolderSearch size={16}/>Ver ubicación</button>}
      <button onClick={() => onInfo(item)}><Info size={16}/>Información</button>
      {onEdit && <>
        <hr/>
        {folder && <>
          <button onClick={() => onEdit({ kind: 'folder', parent: item.path })}><FolderPlus size={16}/>Nueva subcarpeta</button>
          <button onClick={() => onEdit({ kind: 'upload', parent: item.path })}><Upload size={16}/>Subir archivos aquí</button>
        </>}
        <button className="destructive-item" onClick={() => onEdit({ kind: 'remove', item })}><Trash2 size={16}/>Eliminar</button>
      </>}
    </Menu>
  </li>;
}

function More({ onMore }: { onMore: () => void }) {
  const { ref, visible } = useVisible<HTMLButtonElement>();
  useEffect(() => { if (visible) onMore(); }, [visible, onMore]);
  return <button ref={ref} className="subtle-btn load-more" onClick={onMore}>Mostrar más</button>;
}

function ItemSection({ title, items, folder, ...actions }: Actions & { title: string; items: Item[]; folder?: boolean }) {
  const [count, setCount] = useState(60);
  if (!items.length) return null;
  return <section className="content-section" aria-label={title}>
    <h2>{title}<span>{items.length}</span></h2>
    <ul className={folder ? 'folder-grid' : 'file-grid'}>
      {items.slice(0, count).map(item => <ItemCard key={item.path} item={item} {...actions}/>)}
    </ul>
    {items.length > count && <More key={count} onMore={() => setCount(count + 60)}/>}
  </section>;
}

export default function ContentGrid({ view, ...actions }: Actions & { view: 'list' | 'grid' }) {
  const { folders, files, filter, searching, current, clearSearch, go } = actions.explorer;
  const filtered = filter !== 'all' || searching;
  if (!folders.length && !files.length) {
    const empty = filtered
      ? { Icon: FolderSearch, title: 'Sin coincidencias', text: 'Prueba con otro nombre o elimina los filtros.' }
      : current.section === 'favorites'
        ? { Icon: Star, title: 'Todavía no hay favoritos', text: 'En las opciones de una carpeta o archivo, elige «Añadir a favoritos».' }
        : current.section === 'recent'
          ? { Icon: Clock3, title: 'Todavía no hay actividad', text: 'Aquí aparecerán los últimos archivos y carpetas que abras.' }
          : { Icon: FolderOpen, title: 'Esta carpeta está vacía', text: actions.onEdit ? 'Crea una subcarpeta o sube archivos desde la barra de administración.' : 'Todavía no hay archivos en esta ubicación.' };
    return <div className="empty-state">
      <empty.Icon size={36} strokeWidth={1.5}/><h2>{empty.title}</h2><p>{empty.text}</p>
      {filtered ? <button className="subtle-btn" onClick={clearSearch}>Limpiar búsqueda y filtros</button>
        : (current.path || current.section !== 'library') && <button className="subtle-btn" onClick={() => go()}>Volver a mi biblioteca</button>}
    </div>;
  }
  return <div className={`collection view-${view}`}>
    <ItemSection {...actions} items={folders} title="Carpetas" folder/>
    <ItemSection {...actions} items={files} title="Archivos"/>
  </div>;
}