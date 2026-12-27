import { ChevronDown, CloudUpload, FolderPlus, LogOut, NotebookPen, Pencil, ShieldCheck, Trash2 } from 'lucide-react';
import type { Admin } from '../hooks/useAdmin';
import { noteLabels } from '../lib/manifest';
import type { LibDir, Note } from '../types';
import { IconButton } from './Common';
import type { EditorRequest } from './Editor';

type EditAction = (request: EditorRequest) => void;

export function AdminBar({ admin, folder, updates, onSettings, onUpdates, edit }: {
  admin: Admin; folder: LibDir; updates: boolean; onSettings: () => void; onUpdates: () => void; edit: EditAction;
}) {
  return <div className="admin-bar" role="group" aria-label="Administrar biblioteca">
    <button className="admin-profile" aria-label="Opciones de administrador" onClick={onSettings}>
      <ShieldCheck size={19}/><b>{admin.username}</b><span>{admin.destination}</span><ChevronDown size={14}/>
    </button>
    {!admin.ready ? <button className="text-btn connect-destination" onClick={onSettings}>{admin.git ? 'Autorizar GitHub' : 'Vincular proyecto'}</button>
      : !admin.disk && !admin.git && <button className="text-btn connect-destination" onClick={onSettings}>Vincular proyecto</button>}
    <div className="admin-actions">
      {updates ? <button className="primary" onClick={() => edit({ kind: 'note' })}><NotebookPen size={16}/>Nueva anotación</button> : <>
        <button className="subtle-btn" onClick={() => edit({ kind: 'folder', parent: folder.path })}><FolderPlus size={16}/>Nueva carpeta</button>
        <button className="primary" onClick={() => edit({ kind: 'upload', parent: folder.path })}><CloudUpload size={17}/>Subir archivos</button>
        {folder.path && <IconButton label="Eliminar carpeta actual" onClick={() => edit({ kind: 'remove', item: folder })}><Trash2 size={17}/></IconButton>}
        <IconButton label="Anotaciones" onClick={onUpdates}><NotebookPen size={18}/></IconButton>
      </>}
    </div>
    <IconButton className="admin-signout" label="Cerrar sesión" onClick={admin.logout}><LogOut size={17}/></IconButton>
  </div>;
}

const dateFormat = new Intl.DateTimeFormat('es', { day: 'numeric', month: 'long', year: 'numeric' });
export function Updates({ notes, edit, onSettings }: { notes: Note[]; edit?: EditAction; onSettings: () => void }) {
  if (!notes.length) return <section className="empty-state no-notes">
    <NotebookPen size={38} strokeWidth={1.5}/>
    <h2>Aún no hay anotaciones</h2>
    <p>{edit ? 'Usa «Nueva anotación» para contar qué cambios tienes previstos.' : 'Aquí aparecerán las próximas actualizaciones de la biblioteca.'}</p>
    {!edit && <button className="subtle-btn" onClick={onSettings}><ShieldCheck size={16}/>Modo admin</button>}
  </section>;
  return <section aria-label="Anotaciones" className="updates">
    <h2>Anotaciones</h2>
    <ol>{notes.map(note => <li key={note.id}>
      <div className="note-content">
        <div className="note-meta"><span data-status={note.estado}>{noteLabels[note.estado]}</span><time dateTime={note.fecha}>{dateFormat.format(new Date(note.fecha))}</time></div>
        <h3>{note.titulo}</h3>
        {note.texto && <p>{note.texto}</p>}
      </div>
      {edit && <div className="note-actions">
        <IconButton label={`Editar ${note.titulo}`} onClick={() => edit({ kind: 'note', note })}><Pencil size={16}/></IconButton>
        <IconButton label={`Eliminar ${note.titulo}`} onClick={() => edit({ kind: 'remove-note', note })}><Trash2 size={16}/></IconButton>
      </div>}
    </li>)}</ol>
  </section>;
}