import { useEffect } from 'react';
import { ChevronLeft, ChevronRight, Info, Star, X } from 'lucide-react';
import type { Item, LibFile } from '../types';
import { fileCountLabel, formatBytes, kindLabel } from '../lib/fileTypes';
import { parentPath } from '../lib/tree';
import { useFileUrl } from '../lib/reader';
import { FileIcon, IconButton, ItemIcon, Modal, ModalHeader } from './Common';
import { DocumentViewer, Loading, Thumbnail, Unavailable, WaveArt } from './Media';

function previewable(item: Item) {
  if (item.kind === 'office') return ['doc', 'docx', 'xlsx', 'pptx'].includes(item.extension);
  return !['other', 'executable', 'archive'].includes(item.kind);
}

function Player({ file }: { file: LibFile }) {
  const { src, onError, failed } = useFileUrl(file);
  if (failed) {
    const local = file.file || (location.protocol === 'file:' && !file.url.startsWith('https:'));
    return <Unavailable>
      {file.kind === 'image' ? 'No se pudo cargar la imagen. ' : 'No se pudo reproducir este archivo. Puede que el navegador no admita el formato o el códec. '}
      {local ? 'Comprueba que extrajiste todo el proyecto y pulsa «Abrir carpeta local» para leer los archivos actuales.' : 'Comprueba la conexión y vuelve a sincronizar.'}
    </Unavailable>;
  }
  if (!src) return <Loading/>;
  if (file.kind === 'image') return <img className="full-image" draggable={false} src={src} alt={file.name} onError={onError}/>;
  const attributes = {
    src, onError, controls: true, disableRemotePlayback: true,
    controlsList: 'nodownload noremoteplayback', preload: 'metadata', 'aria-label': file.name,
  };
  if (file.kind === 'video') return <video playsInline disablePictureInPicture {...attributes}/>;
  return <div className="audio-player">
    <WaveArt/>
    <h3>{file.name}</h3>
    <audio {...attributes}/>
  </div>;
}

interface Props {
  item: Item;
  info: boolean;
  favorite: boolean;
  images: LibFile[];
  onClose: () => void;
  onOpen: (item: Item) => void;
  onFavorite: () => void;
  onInfo: () => void;
}

export default function ViewerModal({ item, info, favorite, images, onClose, onOpen, onFavorite, onInfo }: Props) {
  const index = images.findIndex(f => f.path === item.path);
  const gallery = item.kind === 'image' && images.length > 1 && index >= 0 && !info;
  useEffect(() => {
    if (!gallery) return;
    const keys = (e: KeyboardEvent) => {
      if (e.key === 'ArrowLeft' && index > 0) onOpen(images[index - 1]);
      if (e.key === 'ArrowRight' && index + 1 < images.length) onOpen(images[index + 1]);
    };
    document.addEventListener('keydown', keys);
    return () => document.removeEventListener('keydown', keys);
  }, [gallery, index, images, onOpen]);

  const star = <IconButton label={favorite ? 'Quitar de favoritos' : 'Añadir a favoritos'} onClick={onFavorite} className={favorite ? 'starred' : ''}>
    <Star size={18} fill={favorite ? 'currentColor' : 'none'}/>
  </IconButton>;
  if (info || item.kind === 'folder' || !previewable(item)) {
    const parent = parentPath(item.path);
    const lines = [
      ['Tipo', item.kind === 'folder' ? 'Carpeta' : kindLabel(item.kind) + (item.extension ? ` (${item.extension.toUpperCase()})` : '')],
      ['Ubicación', 'Mi biblioteca' + (parent ? ' / ' + parent.split('/').join(' / ') : '')],
      ['Tamaño', formatBytes(item.size)],
      item.kind === 'folder' ? ['Contenido', `${item.folders.length} ${item.folders.length === 1 ? 'subcarpeta' : 'subcarpetas'}, ${fileCountLabel(item.fileCount)} en total`] : ['MIME', item.mime],
    ];
    if (item.modified) lines.push(['Modificación', new Date(item.modified).toLocaleString('es')]);
    return <Modal title="Información" onClose={onClose} className="info-modal">
      <ModalHeader title="Información" icon={<Info size={20}/>} onClose={onClose}/>
      <div className="modal-body">
        {item.kind === 'image' && <Thumbnail file={item}/>}
        <div className="info-name"><ItemIcon item={item}/><h3>{item.name}</h3>{star}</div>
        <dl className="details">{lines.map(([key, val]) => <div key={key}><dt>{key}</dt><dd>{val}</dd></div>)}</dl>
        {!previewable(item) ? <p className="help-text">No hay un visor compatible con este formato. Puedes consultar los datos del archivo aquí.</p>
          : <button className="primary w-full" onClick={() => onOpen(item)}>{item.kind === 'folder' ? 'Abrir carpeta' : 'Abrir visor'}</button>}
      </div>
    </Modal>;
  }
  const isDocument = ['office', 'pdf', 'text'].includes(item.kind);
  return <Modal title={item.name} className={`viewer viewer-${item.kind}`} onClose={onClose}>
    <header className="modal-header">
      <FileIcon file={item} size={22}/>
      <div className="flex-1 min-w-0"><h2 className="truncate" title={item.name}>{item.name}</h2>
        <p>{kindLabel(item.kind)} <span>&middot;</span> {formatBytes(item.size)}{gallery && ` (${index + 1} de ${images.length})`}</p>
      </div>
      {star}
      <IconButton label="Información" onClick={onInfo}><Info size={18}/></IconButton>
      <IconButton label="Cerrar visor" onClick={onClose}><X size={20}/></IconButton>
    </header>
    <div className="viewer-body" onContextMenu={e => e.preventDefault()}>
      {isDocument ? <DocumentViewer key={item.path} file={item}/> : <Player key={item.path} file={item}/>}
      {gallery && <>
        <IconButton className="gallery-prev" label="Imagen anterior" disabled={!index} onClick={() => onOpen(images[index - 1])}><ChevronLeft size={24}/></IconButton>
        <IconButton className="gallery-next" label="Imagen siguiente" disabled={index === images.length - 1} onClick={() => onOpen(images[index + 1])}><ChevronRight size={24}/></IconButton>
      </>}
    </div>
  </Modal>;
}