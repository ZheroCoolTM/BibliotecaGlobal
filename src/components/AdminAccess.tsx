import { useEffect, useRef, useState } from 'react';
import {
  ArrowRight, ChevronDown, CircleHelp, Eye, EyeOff, FileJson, FolderOpen, GitBranch, KeyRound,
  LoaderCircle, LockKeyhole, LogOut, NotebookPen, ShieldCheck, Unplug, UserRound,
} from 'lucide-react';
import { describeError, type CatalogModel } from '../hooks/useLibrary';
import type { Admin } from '../hooks/useAdmin';
import { IconButton } from './Common';

export interface AdminAccessProps {
  admin: Admin;
  catalog: CatalogModel;
  onClose: () => void;
  onIndex: () => void;
  onUpdates: () => void;
}

function useAccessSignal() {
  const [job] = useState(() => new AbortController());
  useEffect(() => () => job.abort(), [job]);
  return job.signal;
}

function Login({ admin, catalog, onClose }: AdminAccessProps) {
  const signal = useAccessSignal();
  const user = useRef<HTMLInputElement>(null);
  const password = useRef<HTMLInputElement>(null);
  const [visible, setVisible] = useState(false);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (busy || !user.current || !password.current) return;
    setBusy(true);
    setError('');
    try {
      const ok = await admin.login(user.current.value, password.current.value, signal);
      if (ok && !admin.git && !admin.disk && catalog.library) onClose();
    } catch (e) {
      setError(describeError(e));
      if (password.current) {
        password.current.value = '';
        password.current.focus();
      }
    } finally { setBusy(false); }
  }

  return <form className="modal-body admin-form login-form" onSubmit={submit} onChange={() => setError('')}>
    <div className="admin-intro">
      <h3>Acceso de administrador</h3>
      <p>Gestiona carpetas, sube archivos y publica anotaciones sobre las próximas actualizaciones.</p>
    </div>
    <div className="edit-field">
      <label htmlFor="admin-name">Usuario</label>
      <div className="adorned-field"><UserRound size={17}/>
        <input id="admin-name" name="username" ref={user} autoComplete="username" placeholder="Nombre de usuario" autoCapitalize="none" spellCheck={false} autoFocus required maxLength={100}/>
      </div>
    </div>
    <div className="edit-field">
      <label htmlFor="admin-password">Contraseña</label>
      <div className="adorned-field"><LockKeyhole size={17}/>
        <input id="admin-password" name="password" type={visible ? 'text' : 'password'} ref={password} autoComplete="current-password" placeholder="Tu contraseña" required maxLength={256}/>
        <IconButton label={visible ? 'Ocultar contraseña' : 'Mostrar contraseña'} onClick={() => setVisible(v => !v)}>
          {visible ? <EyeOff size={17}/> : <Eye size={17}/>}
        </IconButton>
      </div>
    </div>
    {error && <p role="alert" className="edit-error">{error}</p>}
    <button className="primary login-submit" disabled={busy || catalog.busy} type="submit">
      {busy ? <><LoaderCircle size={17} className="animate-spin"/>Comprobando...</> : <>Iniciar sesión<ArrowRight size={17}/></>}
    </button>
    <p className="hint">La sesión se cierra al recargar. {admin.git ? 'GitHub requiere un permiso adicional para publicar.' : 'Para modificar el disco tendrás que vincular el proyecto.'}</p>
  </form>;
}

function Access({ admin, catalog, onClose, onIndex, onUpdates }: AdminAccessProps) {
  const signal = useAccessSignal();
  const token = useRef<HTMLInputElement>(null);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [remember, setRemember] = useState(catalog.remembered && !catalog.config.owner);
  const lib = catalog.library;
  const canPick = !!window.showDirectoryPicker && window.self === window.top;
  const account = `${catalog.config.owner}/${catalog.config.repo}`;

  async function authorize(e: React.FormEvent) {
    e.preventDefault();
    if (busy) return;
    setBusy(true);
    setError('');
    try {
      if (admin.git) {
        const value = token.current?.value || '';
        if (token.current) token.current.value = '';
        if (await admin.authorize(value, signal)) onClose();
      } else if (await catalog.linkProject(remember)) onClose();
    } catch (e) {
      if (!(e instanceof DOMException && e.name === 'AbortError')) setError(describeError(e));
    } finally { setBusy(false); }
  }

  return <div className="modal-body admin-form">
    <div className="account-line">
      <span className="account-mark"><ShieldCheck size={21}/></span>
      <div className="min-w-0 flex-1"><strong>{admin.username}</strong><p>Administrador</p></div>
      <button className="text-btn" disabled={busy} onClick={() => { admin.logout(); onClose(); }}><LogOut size={15}/>Cerrar sesión</button>
    </div>
    {lib || admin.git ? <>
      <form className="source-access" onSubmit={authorize}>
        <h3>{admin.git ? <GitBranch size={17}/> : <FolderOpen size={17}/>}{admin.git ? account : admin.disk ? 'Carpeta del proyecto' : 'Copia del navegador'}</h3>
        {admin.git ? (admin.ready ? <>
          <p>Los cambios se publicarán en la rama <b>{admin.branch}</b>. El token solo se conserva durante esta sesión.</p>
          <button className="subtle-btn" type="button" onClick={admin.disconnect}><Unplug size={16}/>Desconectar token</button>
        </> : <>
          <p>Para publicar en este repositorio necesitas un token de GitHub con permiso <b>Contents: Read and write</b>. Solo se envía a GitHub y no se guarda en el dispositivo.</p>
          <div className="edit-field">
            <label htmlFor="git-auth">Token de GitHub</label>
            <div className="adorned-field"><KeyRound size={16}/><input ref={token} type="password" id="git-auth" placeholder="Token de acceso detallado" autoComplete="off" spellCheck={false} required/></div>
          </div>
          <details className="admin-instructions"><summary><CircleHelp size={15}/>Cómo generar el token<ChevronDown size={15}/></summary>
            <p>En tu cuenta de GitHub ve a Settings, Developer settings, Personal access tokens, Fine-grained tokens. Limita el acceso a <b>{account}</b>, con escritura de contenido y fecha de caducidad. Úsalo solo en tu propia copia de confianza.</p>
          </details>
          <button className="primary" type="submit" disabled={busy || catalog.busy}>{busy && <LoaderCircle size={16} className="animate-spin"/>}Autorizar GitHub</button>
        </>) : <>
          {catalog.linked ? <p>Las carpetas, archivos y anotaciones se guardan directamente en tu proyecto. El índice está junto a <b>index.html</b>.</p>
            : <p>{admin.disk ? 'Esta carpeta se abrió en modo de lectura.' : 'Esta copia solo se guarda en el navegador.'} Para editar el disco, vincula la carpeta que contiene <b>index.html</b> y <b>{lib?.root.name}/</b>. Se abrirá el proyecto sin mezclar las dos copias.</p>}
          {canPick && !catalog.config.owner && !catalog.linked && <label className="check-row remember-project">
            <input type="checkbox" checked={remember} onChange={e => setRemember(e.target.checked)}/>Recordar el proyecto para abrirlo en modo lectura
          </label>}
          {canPick ? <button type="submit" className={catalog.linked ? 'subtle-btn' : 'primary'} disabled={busy || catalog.busy}>
            {busy ? <LoaderCircle size={16} className="animate-spin"/> : <FolderOpen size={16}/>}{catalog.linked ? 'Vincular otro proyecto' : 'Vincular proyecto'}
          </button> : <p className="hint">Para escribir en el disco abre el sitio en una pestaña propia de Chrome o Edge de escritorio.</p>}
        </>}
        {error && <p className="edit-error" role="alert">{error}</p>}
      </form>
      {lib && <div className="admin-links">
        <button onClick={onIndex} disabled={busy}><FileJson size={17}/>biblioteca.json<ArrowRight size={15}/></button>
        <button onClick={onUpdates} disabled={busy}><NotebookPen size={17}/>Anotaciones<ArrowRight size={15}/></button>
      </div>}
      {admin.ready && <button className="subtle-btn" onClick={onClose} disabled={busy}>Volver al explorador</button>}
    </> : <p>Configura el repositorio o abre una carpeta local para poder administrar la biblioteca.</p>}
  </div>;
}

export default function AdminAccess(props: AdminAccessProps) {
  return props.admin.active ? <Access {...props}/> : <Login {...props}/>;
}