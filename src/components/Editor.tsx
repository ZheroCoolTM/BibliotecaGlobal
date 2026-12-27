import { useRef, useState } from 'react';
import {
  CloudUpload, FileJson, FolderPlus, HardDrive, LoaderCircle, NotebookPen, RefreshCw, Trash2, X,
} from 'lucide-react';
import { type Admin } from '../hooks/useAdmin';
import { describeError, type CatalogModel } from '../hooks/useLibrary';
import { type Edit, noteLabels, serialize } from '../lib/manifest';
import { fileCountLabel, formatBytes } from '../lib/fileTypes';
import type { Item, Library, Note, NoteStatus } from '../types';
import { IconButton, Modal, ModalHeader } from './Common';

export type EditorRequest =
  | { kind: 'folder' | 'upload'; parent: string }
  | { kind: 'remove'; item: Item }
  | { kind: 'note'; note?: Note }
  | { kind: 'remove-note'; note: Note }
  | { kind: 'reindex' };

interface Props {
  request: EditorRequest;
  admin: Admin;
  catalog: CatalogModel;
  lib: Library;
  onClose: () => void;
  onSaved: (edit: Edit) => void;
}

function FilesField({ files, change }: { files: File[]; change: (files: File[]) => void }) {
  const [dragging, setDragging] = useState(false);
  const input = useRef<HTMLInputElement>(null);
  function add(list: FileList | null) {
    if (list) change([...files, ...Array.from(list)]);
  }
  return <div className="files-field">
    <input ref={input} type="file" multiple hidden aria-label="Seleccionar archivos" onChange={e => { add(e.target.files); e.target.value = ''; }}/>
    <button type="button" className={`file-drop ${dragging ? 'dragging' : ''}`} onClick={() => input.current?.click()}
      onDragOver={e => { e.preventDefault(); setDragging(true); }} onDragLeave={() => setDragging(false)}
      onDrop={e => { e.preventDefault(); setDragging(false); add(e.dataTransfer.files); }}>
      <CloudUpload size={28}/>
      <strong>Seleccionar archivos</strong>
      <span>O arrastra aquí documentos, imágenes, audio y video</span>
    </button>
    {!!files.length && <ul className="upload-list">
      {files.map((file, i) => <li key={file.name + i}>
        <span className="truncate" title={file.name}>{file.name}</span><small>{formatBytes(file.size)}</small>
        <IconButton label={`Quitar ${file.name}`} onClick={() => change(files.filter((_, idx) => idx !== i))}><X size={15}/></IconButton>
      </li>)}
    </ul>}
  </div>;
}

function Destination({ lib, value, onChange }: { lib: Library; value: string; onChange: (path: string) => void }) {
  const paths = Array.from(lib.items.values()).filter(i => i.kind === 'folder' && i.path).map(i => i.path).sort((a, b) => a.localeCompare(b, 'es'));
  return <label className="edit-field">Carpeta de destino
    <select value={value} onChange={e => onChange(e.target.value)} aria-label="Carpeta de destino">
      <option value="">Mi biblioteca</option>
      {paths.map(path => <option key={path} value={path}>Mi biblioteca / {path.split('/').join(' / ')}</option>)}
    </select>
  </label>;
}

export default function Editor({ request, admin, catalog, lib, onClose, onSaved }: Props) {
  const mode = request.kind;
  const [parent, setParent] = useState('parent' in request ? request.parent : '');
  const [name, setName] = useState('');
  const [files, setFiles] = useState<File[]>([]);
  const selected = 'note' in request ? request.note : undefined;
  const [title, setTitle] = useState(selected?.titulo ?? '');
  const [text, setText] = useState(selected?.texto ?? '');
  const [status, setStatus] = useState<NoteStatus>(selected?.estado ?? 'pendiente');
  const [error, setError] = useState('');
  const [heading, Icon, submitLabel] = {
    folder: ['Nueva carpeta', FolderPlus, 'Crear carpeta'],
    upload: ['Subir archivos', CloudUpload, 'Subir archivos'],
    remove: [request.kind === 'remove' && request.item.kind === 'folder' ? 'Eliminar carpeta' : 'Eliminar archivo', Trash2, 'Eliminar'],
    note: [selected ? 'Editar anotación' : 'Nueva anotación', NotebookPen, 'Guardar anotación'],
    'remove-note': ['Eliminar anotación', Trash2, 'Eliminar'],
    reindex: ['biblioteca.json', FileJson, 'Actualizar índice'],
  }[mode] as [string, typeof FolderPlus, string];
  const destructive = mode === 'remove' || mode === 'remove-note';
  const blocked = !!catalog.saving;
  function close() { if (!blocked) onClose(); }
  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (catalog.busy) return;
    let edit: Edit;
    switch (request.kind) {
      case 'folder': edit = { kind: 'folder', name, parent }; break;
      case 'upload': edit = { kind: 'upload', files, parent }; break;
      case 'remove': edit = { kind: 'remove', path: request.item.path }; break;
      case 'note': edit = { kind: 'note', id: selected?.id, estado: status, titulo: title, texto: text }; break;
      case 'remove-note': edit = { kind: 'remove-note', id: request.note.id }; break;
      case 'reindex': edit = { kind: 'reindex' }; break;
    }
    setError('');
    try { await admin.save(edit); onSaved(edit); }
    catch (error) { setError(describeError(error)); }
  }
  return <Modal title={heading} onClose={close} className={`edit-modal ${destructive ? 'is-danger' : ''}`}>
    <ModalHeader icon={<Icon size={21}/>} title={heading} onClose={close} busy={blocked}/>
    <form className="modal-body admin-form" onSubmit={submit} onChange={() => setError('')}>
      <fieldset className="edit-fields" disabled={blocked}>
        {mode === 'folder' && <label className="edit-field">Nombre de la carpeta
          <input autoFocus required placeholder="Ej. Viajes o Viajes/2027" value={name} onChange={e => setName(e.target.value)}/>
        </label>}
        {(mode === 'folder' || mode === 'upload') && <Destination lib={lib} value={parent} onChange={setParent}/>}
        {mode === 'upload' && <FilesField files={files} change={files => { setFiles(files); setError(''); }}/>}
        {request.kind === 'remove' && <div className="admin-intro delete-message">
          <p>¿Eliminar {request.item.kind === 'folder' ? 'la carpeta' : 'el archivo'} <b>«{request.item.name}»</b>?</p>
          <p>{request.item.kind === 'folder' && `Se eliminará todo su contenido, incluidas las subcarpetas (${fileCountLabel(request.item.fileCount)}). `}Esta operación no se puede deshacer desde la aplicación.</p>
          <span>Mi biblioteca / {request.item.path.split('/').join(' / ')}</span>
        </div>}
        {request.kind === 'remove-note' && <div className="admin-intro delete-message">
          <p>¿Eliminar la anotación <b>«{request.note.titulo}»</b>?</p><p>Dejará de aparecer en Actualizaciones.</p>
        </div>}
        {mode === 'note' && <>
          <label className="edit-field">Título
            <input autoFocus placeholder="¿Qué tienes previsto actualizar?" value={title} onChange={e => setTitle(e.target.value)} maxLength={120} required/>
          </label>
          <label className="edit-field">Anotación
            <textarea placeholder="Detalles de la próxima actualización" rows={5} maxLength={5000} value={text} onChange={e => setText(e.target.value)}/>
          </label>
          <label className="edit-field">Estado
            <select value={status} onChange={e => setStatus(e.target.value as NoteStatus)}>
              {Object.entries(noteLabels).map(([key, title]) => <option key={key} value={key}>{title}</option>)}
            </select>
          </label>
        </>}
        {mode === 'reindex' && <div className="admin-intro index-preview">
          <p>El índice se guarda con cada cambio. Si has añadido contenido fuera del sitio, sincroniza la biblioteca antes de actualizarlo.</p>
          {lib.manifest ? <pre>{serialize(lib.manifest)}</pre> : <p>No hay un índice guardado. Se creará al hacer el primer cambio.</p>}
        </div>}
      </fieldset>
      <div className="edit-target">
        <HardDrive size={16}/>
        <span>{admin.git ? `GitHub: ${lib.title} / ${admin.branch}. Los cambios serán públicos.` : admin.disk ? 'Proyecto en disco. Los cambios afectan a los archivos originales.' : 'Solo en este navegador. No modifica la carpeta del proyecto.'}</span>
      </div>
      {(error || lib.indexError) && <p className="edit-error" role="alert">{error || lib.indexError}</p>}
      <div className="form-actions">
        <button type="button" disabled={blocked} className="subtle-btn" onClick={close}>{mode === 'reindex' ? 'Cerrar' : 'Cancelar'}</button>
        <button type="submit" className={`primary ${destructive ? 'danger-btn' : ''}`}
          disabled={catalog.busy || !admin.ready || !!lib.indexError || (mode === 'upload' && !files.length)}>
          {blocked ? <><LoaderCircle size={16} className="animate-spin"/><span role="status">{catalog.saving}</span></>
            : <>{mode === 'reindex' && <RefreshCw size={15}/>}{submitLabel}</>}
        </button>
      </div>
    </form>
  </Modal>;
}