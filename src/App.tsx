import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import {
  ArrowLeft, ArrowRight, CheckCircle2, ChevronRight, CircleAlert, FolderOpen, House, LoaderCircle,
  Menu as MenuIcon, Moon, Palette, PanelLeftOpen, RefreshCw, Search, Settings, Sun, X,
} from 'lucide-react';
import { IconButton, Logo } from './components/Common';
import ContentGrid, { ViewTools } from './components/ContentGrid';
import Panels, { type Panel } from './components/Panels';
import Sidebar from './components/Sidebar';
import ViewerModal from './components/ViewerModal';
import { AdminBar, Updates } from './components/AdminBar';
import Editor, { type EditorRequest } from './components/Editor';
import { useAdmin, type Admin } from './hooks/useAdmin';
import { titleFor, useExplorer, type Explorer } from './hooks/useExplorer';
import { useLibrary, type CatalogModel } from './hooks/useLibrary';
import { useThemePrefs, type Appearance } from './hooks/useTheme';
import { makeLibrary, parentPath, sortItems } from './lib/tree';
import type { Edit } from './lib/manifest';
import type { Item, Library } from './types';

const empty = makeLibrary([], { source: 'github', rootName: '', title: 'GitHub', key: 'pending' });

function Breadcrumbs({ explorer }: { explorer: Explorer }) {
  const { current, go, clearSearch, searching } = explorer;
  const segments = current.path ? current.path.split('/') : [];
  const nav = useRef<HTMLElement>(null);
  useLayoutEffect(() => { if (nav.current) nav.current.scrollLeft = nav.current.scrollWidth; }, [current.path]);
  if (!current.path && !searching) return null;
  return <nav className="breadcrumbs" ref={nav} aria-label="Ruta de navegación">
    <button onClick={() => go()}><House size={15}/>Mi biblioteca</button>
    {segments.map((segment, i) => <span key={i}>
      <ChevronRight size={14}/>
      <button onClick={() => go(segments.slice(0, i + 1).join('/'))}>{segment}</button>
    </span>)}
    {searching && <span><ChevronRight size={14}/><button onClick={clearSearch}>Búsqueda <X size={13}/></button></span>}
  </nav>;
}

function Workspace({ catalog, lib, appearance, admin }: { catalog: CatalogModel; lib: Library; appearance: Appearance; admin: Admin }) {
  const { prefs, update } = appearance;
  const explorer = useExplorer(lib, prefs);
  const { current, dir, go, move, query, setQuery, clearSearch, searching } = explorer;
  const [mobileOpen, setMobileOpen] = useState(false);
  const [panel, setPanel] = useState<Panel | null>(null);
  const [editing, setEditing] = useState<EditorRequest | null>(null);
  const [viewer, setViewer] = useState<{ path: string; info: boolean } | null>(null);
  const search = useRef<HTMLInputElement>(null);
  const main = useRef<HTMLElement>(null);
  const item = viewer && lib.items.get(viewer.path);
  const title = searching ? 'Resultados de búsqueda' : current.path ? dir.name : titleFor[current.section];
  const updates = current.section === 'updates' && !searching;
  const viewKey = `${current.section}:${current.path}:${searching}:${explorer.filter}`;

  function show(next: Panel) {
    setMobileOpen(false);
    setPanel(next);
  }

  function open(node: Item) {
    setMobileOpen(false);
    if (node.kind === 'folder') {
      setViewer(null);
      go(node.path);
    } else {
      explorer.remember(node);
      setViewer({ path: node.path, info: false });
    }
  }

  function sync() {
    if (lib.source !== 'github' && lib.source !== 'browser' && !catalog.hasHandle) show('sync');
    else admin.sync();
  }

  function openUpdates() {
    setPanel(null);
    setMobileOpen(false);
    go('', 'updates');
  }

  function edit(request: EditorRequest) {
    if (!admin.active || (!admin.ready && request.kind !== 'reindex')) { show('admin'); return; }
    setPanel(null);
    setEditing(request);
  }

  function saved(action: Edit) {
    setEditing(null);
    if (action.kind === 'folder' || action.kind === 'upload') go(action.parent);
    if (action.kind === 'remove' && action.path === current.path) go(parentPath(action.path));
    if (action.kind === 'note' || action.kind === 'remove-note') openUpdates();
  }

  useLayoutEffect(() => { main.current?.scrollTo(0, 0); }, [viewKey, query]);
  useEffect(() => {
    function handleKey(e: KeyboardEvent) {
      if (document.querySelector('dialog[open], .popover')) return;
      if (e.key === 'Escape') {
        if (mobileOpen) setMobileOpen(false);
        else { clearSearch(); search.current?.blur(); }
      }
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setMobileOpen(false);
        search.current?.select();
        search.current?.focus();
      }
      if (e.altKey && (e.key === 'ArrowLeft' || e.key === 'ArrowRight')) {
        e.preventDefault();
        move(e.key === 'ArrowLeft' ? 'back' : 'forward');
      }
    }
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [mobileOpen, move, clearSearch]);

  const folder = item?.kind === 'image' && lib.items.get(parentPath(item.path));
  const images = folder && folder.kind === 'folder' ? sortItems(folder.files.filter(f => f.kind === 'image'), prefs.sort, prefs.desc) : [];
  const isDark = prefs.mode === 'dark';
  return <div className={`workspace ${prefs.collapsed ? 'collapsed' : ''} ${mobileOpen ? 'nav-open' : ''}`}>
    <div className="sidebar-slot">
      <Sidebar lib={lib} catalog={catalog} explorer={explorer} onOpen={open}
        onCollapse={() => update({ collapsed: true })} onDismiss={() => setMobileOpen(false)}
        onConfig={() => show('settings')} onHelp={() => show('help')} onSource={() => show('source')}/>
    </div>
    {mobileOpen && <button aria-label="Ocultar navegación" className="nav-backdrop" onClick={() => setMobileOpen(false)}/>}
    <div className="main-panel">
      <header className="topbar">
        <IconButton className="mobile-toggle" label="Abrir panel lateral" onClick={() => setMobileOpen(true)}><MenuIcon size={21}/></IconButton>
        <button className="mobile-brand" onClick={() => go()}><Logo/>Biblioteca Global</button>
        {prefs.collapsed && <IconButton className="desktop-toggle" label="Mostrar panel lateral" onClick={() => update({ collapsed: false })}><PanelLeftOpen size={19}/></IconButton>}
        <div className="history-tools">
          <IconButton label="Atrás" disabled={!explorer.canBack} onClick={() => move('back')}><ArrowLeft size={19}/></IconButton>
          <IconButton label="Adelante" disabled={!explorer.canForward} onClick={() => move('forward')}><ArrowRight size={19}/></IconButton>
        </div>
        <div className="search-box">
          <Search size={18}/>
          <input ref={search} type="search" aria-label="Buscar en la biblioteca" placeholder="Buscar en la biblioteca..." value={query}
            onChange={e => setQuery(e.target.value)} spellCheck={false} autoComplete="off"/>
          {query ? <IconButton label="Limpiar búsqueda" onClick={() => { clearSearch(); search.current?.focus(); }}><X size={16}/></IconButton>
            : <kbd>{/Mac|iPhone|iPad/i.test(navigator.platform) ? 'Cmd K' : 'Ctrl K'}</kbd>}
        </div>
        <div className="top-actions">
          <button className="primary sync-btn" aria-label="Sincronizar" title="Sincronizar biblioteca" onClick={sync} disabled={catalog.busy}>
            <RefreshCw className={catalog.busy ? 'animate-spin' : ''} size={16} strokeWidth={2.2}/><span>{catalog.busy ? 'Sincronizando' : 'Sincronizar'}</span>
          </button>
          <span className="tool-divider"/>
          <IconButton className="quick-theme" label={isDark ? 'Tema claro' : 'Tema oscuro'} onClick={() => update({ mode: isDark ? 'light' : 'dark' })}>
            {isDark ? <Sun size={20}/> : <Moon size={19}/>}
          </IconButton>
          <IconButton label="Personalizar apariencia" onClick={() => show('appearance')}><Palette size={20}/></IconButton>
          <IconButton className={'admin-gear' + (admin.active ? ' signed-in' : '')} label="Configuración y modo admin" onClick={() => show('admin')}><Settings size={20}/></IconButton>
        </div>
      </header>

      <main ref={main} className="main-scroll">
        <div className="main-content">
          <Breadcrumbs explorer={explorer}/>
          <div className="main-heading">
            <div className="heading-title">
              {explorer.canBack && <IconButton className="back-mobile" label="Volver" onClick={() => move('back')}><ArrowLeft size={20}/></IconButton>}
              <h1 className="truncate" title={title}>{title}</h1>
            </div>
            {catalog.library && !updates && <ViewTools explorer={explorer} appearance={appearance} dates={!!lib.root.modified}/>}
          </div>
          {admin.active && catalog.library && <AdminBar admin={admin} folder={dir} updates={updates} onSettings={() => show('admin')} onUpdates={openUpdates} edit={edit}/>}
          {searching && current.path && <div className="search-scope">
            <button aria-pressed={!explorer.inside} onClick={() => explorer.setInside(false)}>Toda la biblioteca</button>
            <button aria-pressed={explorer.inside} onClick={() => explorer.setInside(true)}>Esta carpeta</button>
          </div>}
          {catalog.pending && <div className="reopen-project">
            <FolderOpen size={17}/><span>El navegador necesita permiso para leer el proyecto vinculado.</span>
            <button className="text-btn" disabled={catalog.busy} onClick={() => void catalog.reopenProject()}>Volver a abrir</button>
            <button className="text-btn" disabled={catalog.busy} onClick={() => void catalog.forgetProject().catch(() => catalog.setError('No se pudo olvidar el proyecto.'))}>Olvidar</button>
          </div>}
          {(catalog.error || lib.indexError) && <div className="error-banner" role="alert">
            <CircleAlert size={19}/>
            <p>{catalog.error || lib.indexError} {catalog.error && catalog.library && !lib.warning && 'Se conserva la última lectura disponible.'}</p>
            <button disabled={catalog.busy} onClick={sync}>Reintentar</button>
            {catalog.error && catalog.library && <IconButton label="Descartar aviso" onClick={() => catalog.setError('')}><X size={17}/></IconButton>}
          </div>}
          {catalog.library ? updates
            ? <Updates notes={lib.manifest?.anotaciones ?? []} edit={admin.active ? edit : undefined} onSettings={() => show('admin')}/>
            : <ContentGrid key={viewKey} view={prefs.view} explorer={explorer} onEdit={admin.active ? edit : undefined} onOpen={open} onInfo={node => setViewer({ path: node.path, info: true })}/>
            : catalog.busy ? <div className="empty-state" role="status"><LoaderCircle className="animate-spin" size={30}/><h2>Leyendo el repositorio...</h2>
              {catalog.progress > 0 && <p>{catalog.progress} consultas completadas</p>}
            </div> : <div className="empty-state">
              <FolderOpen size={36}/><h2>No se pudo leer la biblioteca</h2>
              <p>Comprueba el origen o elige la carpeta de tu equipo.</p>
              <div className="form-actions"><button className="primary" onClick={() => show('settings')}>Configurar GitHub</button>
                <button className="subtle-btn" onClick={() => void catalog.chooseFolder()}>Abrir carpeta local</button></div>
            </div>}
        </div>
      </main>
    </div>
    {catalog.notice && <div className="notice" role="status"><CheckCircle2 size={18}/>{catalog.notice}</div>}
    {item && <ViewerModal item={item} info={viewer!.info} favorite={explorer.favorites.includes(item.path)} images={images}
      onClose={() => setViewer(null)} onOpen={open} onInfo={() => setViewer({ path: item.path, info: true })} onFavorite={() => explorer.toggleFavorite(item)}/>}
    {panel && <Panels panel={panel} onClose={() => setPanel(null)} appearance={appearance} catalog={catalog} show={show}
      admin={admin} onIndex={() => edit({ kind: 'reindex' })} onUpdates={openUpdates}/>}
    {editing && admin.active && <Editor request={editing} lib={lib} admin={admin} catalog={catalog} onClose={() => setEditing(null)} onSaved={saved}/>}
  </div>;
}

export default function App() {
  const catalog = useLibrary();
  const admin = useAdmin(catalog);
  const appearance = useThemePrefs();
  const lib = catalog.library ?? empty;
  return <>
    <input hidden type="file" multiple {...{ webkitdirectory: '' }} ref={catalog.fileInput} aria-label="Seleccionar carpeta local" onChange={e => {
      catalog.selectFiles(Array.from(e.currentTarget.files || []));
      e.currentTarget.value = '';
    }}/>
    <Workspace key={lib.key} lib={lib} appearance={appearance} catalog={catalog} admin={admin}/>
  </>;
}