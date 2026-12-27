import { useEffect, useRef, useState } from 'react';
import {
  Check, ChevronDown, CircleHelp, FolderOpen, GitBranch, HardDrive, LoaderCircle, Moon, Palette,
  Pipette, RefreshCw, RotateCcw, Settings, ShieldCheck, Sun,
} from 'lucide-react';
import { configProblem } from '../config';
import { githubLibrary } from '../lib/github';
import { fileCountLabel, formatBytes } from '../lib/fileTypes';
import { DEFAULTS, onColor, type Appearance } from '../hooks/useTheme';
import { describeError, type CatalogModel } from '../hooks/useLibrary';
import { Modal, ModalHeader } from './Common';
import AdminAccess, { type AdminAccessProps } from './AdminAccess';

export type Panel = 'appearance' | 'settings' | 'admin' | 'help' | 'source' | 'sync';

const colors = [DEFAULTS.accent, '#536bea', '#248ce9', '#0dafa4', '#36ab68', '#f2a331', '#ec6548', '#e24f9e'];

function AppearancePanel({ prefs, update }: Appearance) {
  const [hex, setHex] = useState(prefs.accent.toUpperCase());
  function selectColor(accent: string) {
    setHex(accent.toUpperCase());
    if (/^#[\da-f]{6}$/i.test(accent)) update({ accent: accent.toLowerCase() });
  }
  return <div className="modal-body appearance-body">
    <fieldset><legend>Tema</legend>
      <div className="segmented">
        <button aria-pressed={prefs.mode === 'light'} onClick={() => update({ mode: 'light' })}><Sun size={17}/>Claro</button>
        <button aria-pressed={prefs.mode === 'dark'} onClick={() => update({ mode: 'dark' })}><Moon size={17}/>Oscuro</button>
      </div>
    </fieldset>
    <fieldset><legend>Color de acento</legend>
      <div className="swatches">{colors.map(color => <button key={color} style={{ background: color, color: onColor(color) }}
        aria-label={color} aria-pressed={prefs.accent === color} onClick={() => selectColor(color)}>
        {prefs.accent === color && <Check size={17}/>}
      </button>)}</div>
      <div className="color-row">
        <label className="native-color" style={{ background: prefs.accent, color: onColor(prefs.accent) }}>
          <Pipette size={17}/><input aria-label="Elegir otro color" type="color" value={prefs.accent} onChange={e => selectColor(e.target.value)}/>
        </label>
        <label className="hex-field">HEX<input value={hex} spellCheck={false} maxLength={7} aria-label="Color HEX"
          onChange={e => selectColor('#' + e.target.value.replace(/^#/, ''))}
          onBlur={() => selectColor(/^#[\da-f]{3}$/i.test(hex) ? '#' + Array.from(hex.slice(1)).map(c => c + c).join('') : prefs.accent)}/></label>
      </div>
    </fieldset>
    <fieldset><legend>Tamaño de las tarjetas</legend>
      <div className="segmented">{(['compact', 'medium', 'large'] as const).map((size, i) => <button key={size}
        aria-pressed={prefs.cardSize === size} onClick={() => update({ cardSize: size, view: 'grid' })}>{['Pequeño', 'Mediano', 'Grande'][i]}</button>)}</div>
    </fieldset>
    <div className="form-actions">
      <button className="subtle-btn" onClick={() => { update(DEFAULTS); selectColor(DEFAULTS.accent); }}><RotateCcw size={15}/>Restablecer</button>
      <span className="hint">Los cambios se guardan en este navegador.</span>
    </div>
  </div>;
}

function ConfigPanel({ catalog, onClose }: { catalog: CatalogModel; onClose: () => void }) {
  const [draft, setDraft] = useState(catalog.config);
  const [result, setResult] = useState<{ message: string; success: boolean }>();
  const [submitting, setSubmitting] = useState(false);
  const test = useRef<AbortController | null>(null);
  useEffect(() => () => test.current?.abort(), []);
  const update = (key: keyof typeof draft, value: string | boolean | number) => {
    setDraft(current => ({ ...current, [key]: value }));
    setResult(undefined);
  };

  async function submit(action: 'test' | 'save' | 'auto') {
    const clean = { ...draft, owner: draft.owner.trim(), repo: draft.repo.trim(), branch: draft.branch.trim(), libraryRoot: draft.libraryRoot.trim(), siteBase: draft.siteBase.trim() };
    const problem = configProblem(clean);
    if (action !== 'auto' && problem) { setResult({ message: problem, success: false }); return; }
    setSubmitting(true);
    setResult(undefined);
    try {
      if (action === 'test') {
        test.current = new AbortController();
        const { root } = await githubLibrary(clean, test.current.signal);
        setResult({ success: true, message: `Conexión correcta. ${root.name}: ${fileCountLabel(root.fileCount)} en total.` });
      } else if (await catalog.connect(action === 'auto' ? null : clean)) onClose();
    } catch (e) { setResult({ message: describeError(e), success: false }); }
    finally { setSubmitting(false); }
  }
  return <form className="modal-body config-body" onSubmit={e => { e.preventDefault(); void submit('save'); }}>
    <p>En GitHub Pages se detecta el repositorio público de este sitio. Completa estos campos solo para usar otro origen.</p>
    <fieldset disabled={submitting} className="fields-grid">
      <label>Usuario u organización<input value={draft.owner} onChange={e => update('owner', e.target.value)} placeholder="usuario" autoComplete="off" spellCheck={false}/></label>
      <label>Repositorio<input value={draft.repo} onChange={e => update('repo', e.target.value)} placeholder="mi-repositorio" autoComplete="off" spellCheck={false}/></label>
      <label>Rama<input value={draft.branch} onChange={e => update('branch', e.target.value)} placeholder="Predeterminada" spellCheck={false}/></label>
      <label>Carpeta raíz<input value={draft.libraryRoot} onChange={e => update('libraryRoot', e.target.value)} placeholder="2Biblioteca o Biblioteca" spellCheck={false}/></label>
    </fieldset>
    <details className="extra-options">
      <summary>Opciones avanzadas<ChevronDown size={16}/></summary>
      <fieldset disabled={submitting} className="fields-grid">
        <label>URL base del sitio<input value={draft.siteBase} onChange={e => update('siteBase', e.target.value)} placeholder="Automática" type="url"/></label>
        <label>Caché de la estructura<select value={draft.cacheMinutes} onChange={e => update('cacheMinutes', Number(e.target.value))}>
          <option value={0}>Desactivada</option><option value={5}>5 minutos</option><option value={15}>15 minutos</option><option value={60}>1 hora</option><option value={1440}>24 horas</option>
        </select></label>
        <label className="check-row"><input type="checkbox" checked={draft.refreshOnStart} onChange={e => update('refreshOnStart', e.target.checked)}/>Consultar GitHub siempre al abrir</label>
      </fieldset>
    </details>
    <p className="hint">No introduzcas claves ni tokens en estos campos. La conexión manual solo cambia este navegador.</p>
    {result && <p role="status" className={result.success ? 'success-text' : 'error-text'}>{result.message}</p>}
    <div className="form-actions">
      <button className="subtle-btn" type="button" disabled={submitting} onClick={() => submit('test')}>Probar conexión</button>
      <button className="primary" disabled={submitting} type="submit">{submitting && <LoaderCircle size={16} className="animate-spin"/>}Guardar y sincronizar</button>
    </div>
    <button type="button" disabled={submitting} className="text-btn" onClick={() => submit('auto')}><RotateCcw size={15}/>Restaurar detección automática</button>
  </form>;
}

function HelpPanel() {
  return <div className="modal-body help-body">
    <section><h3>Organizar la biblioteca</h3>
      <p>Coloca <b>2Biblioteca/</b> junto a <b>index.html</b>. Sus subcarpetas aparecen en el lateral y sus archivos en el área central. Si no existe, se busca <b>Biblioteca/</b>.</p>
      <p>Usa <b>Portada.jpg</b> o <b>cover.png</b> dentro de una carpeta para darle una miniatura.</p>
    </section>
    <section><h3>En tu equipo</h3>
      <p>Abre el index.html con doble clic. Si modificas la carpeta, pulsa <b>Abrir carpeta local</b> y elige 2Biblioteca. El navegador necesita permiso para leerla. Los archivos se quedan en tu equipo.</p>
    </section>
    <section><h3>Publicar en GitHub Pages</h3>
      <p>Sube index.html, biblioteca.json, .nojekyll y 2Biblioteca/ a la raíz del repositorio público. En Settings &gt; Pages selecciona <b>Deploy from a branch</b>, la rama y <b>/ (root)</b>. No se necesita instalar nada.</p>
      <p>Abre la dirección de Pages y pulsa <b>Sincronizar</b> para consultar los cambios. La API pública de GitHub limita las consultas sin autenticar.</p>
    </section>
    <section><h3>Modo admin</h3>
      <p>En Configuración, abre <b>Modo admin</b> e inicia sesión. Vincula la carpeta del proyecto para editar el disco o autoriza GitHub para publicar. «Este navegador» es una copia privada y no modifica los originales.</p>
      <p>Crea carpetas, sube archivos a la carpeta activa y usa los tres puntos para eliminar. En <b>Actualizaciones</b> puedes publicar y editar anotaciones. Cada operación actualiza biblioteca.json en el destino elegido.</p>
    </section>
    <section><h3>Consulta y privacidad</h3>
      <p>El visor no ofrece descargas. Los archivos de un repositorio público siguen siendo accesibles. Los archivos privados requieren autenticación y un servicio que controle el acceso.</p>
    </section>
    <section><h3>Atajos</h3><p>Ctrl o Cmd + K: buscar. Alt + flecha: historial. Flechas: cambiar de imagen. Esc: cerrar.</p></section>
  </div>;
}

interface Props extends AdminAccessProps {
  panel: Panel;
  appearance: Appearance;
  show: (panel: Panel) => void;
}

function SourcePanel({ catalog, onClose, show, panel, admin }: Props) {
  const library = catalog.library;
  const remote = library?.source === 'github';
  const [error, setError] = useState('');
  return <div className="modal-body source-body">
    {library && panel !== 'sync' && <dl className="details">
      <div><dt>Origen</dt><dd>{remote ? library.title : 'Este equipo'}</dd></div>
      <div><dt>Directorio raíz</dt><dd>{library.root.name}</dd></div>
      <div><dt>Contenido</dt><dd>{fileCountLabel(library.root.fileCount)} &middot; {formatBytes(library.root.size)}</dd></div>
      {library.synced && <div><dt>Última lectura</dt><dd>{new Date(library.synced).toLocaleString('es')}</dd></div>}
      {remote && library.remaining && <div><dt>Consultas disponibles</dt><dd>{library.remaining}</dd></div>}
    </dl>}
    {remote ? <p>Se lee la estructura publicada en GitHub. Sincroniza para consultar los últimos cambios de la rama.</p>
      : library?.source === 'browser' ? <p>Esta copia guarda los cambios en el almacenamiento de este navegador. Para editar el disco o publicar en GitHub, elige el origen correspondiente antes de hacer los cambios.</p>
      : <p>{library?.source === 'package' ? 'Estás viendo el índice incluido con el proyecto. ' : ''}Para leer los cambios de tu equipo, elige la carpeta <b>{library?.root.name ?? '2Biblioteca'}</b> que está junto a <b>index.html</b>. El navegador pide permiso y no se sube ningún archivo.</p>}
    {!remote && <p>En la dirección de GitHub Pages, la lectura del repositorio público es automática.</p>}
    {error && <p role="alert" className="error-text">{error}</p>}
    <div className="form-actions">
      <button className="subtle-btn" onClick={() => show('settings')}><GitBranch size={16}/>Configurar GitHub</button>
      {remote ? <button className="primary" onClick={() => { onClose(); admin.sync(); }}><RefreshCw size={16}/>Sincronizar</button>
        : <button className="primary" onClick={() => { onClose(); void catalog.chooseFolder(); }}><FolderOpen size={16}/>Elegir carpeta</button>}
    </div>
    {library?.source === 'local' && <button className="text-btn" disabled={catalog.busy} onClick={async () => {
      try {
        if (catalog.remembered) await catalog.forgetProject();
        if (await catalog.connect(null)) onClose();
      } catch (e) { setError(describeError(e)); }
    }}>{catalog.remembered ? 'Olvidar proyecto y volver al sitio' : 'Volver al origen del sitio'}</button>}
  </div>;
}

export default function Panels(props: Props) {
  const { panel, onClose, catalog, appearance, show } = props;
  if (panel === 'settings' || panel === 'admin') {
    return <Modal title="Configuración" onClose={onClose} className="panel-settings">
      <ModalHeader title="Configuración" icon={<Settings size={21}/>} onClose={onClose}/>
      <div className="settings-tabs">
        <button aria-pressed={panel === 'settings'} onClick={() => show('settings')}><GitBranch size={16}/>Repositorio</button>
        <button aria-pressed={panel === 'admin'} onClick={() => show('admin')}><ShieldCheck size={17}/>Modo admin</button>
      </div>
      {panel === 'settings' ? <ConfigPanel catalog={catalog} onClose={onClose}/> : <AdminAccess {...props}/>}
    </Modal>;
  }
  const { title, Icon } = {
    appearance: { title: 'Apariencia', Icon: Palette },
    source: { title: 'Origen de la biblioteca', Icon: HardDrive },
    sync: { title: 'Sincronizar carpeta local', Icon: RefreshCw },
    help: { title: 'Ayuda', Icon: CircleHelp },
  }[panel];
  return <Modal title={title} onClose={onClose} className={`panel-${panel}`}>
    <ModalHeader title={title} icon={<Icon size={21}/>} onClose={onClose}/>
    {panel === 'appearance' ? <AppearancePanel {...appearance}/>
      : panel === 'help' ? <HelpPanel/> : <SourcePanel {...props}/>}
  </Modal>;
}