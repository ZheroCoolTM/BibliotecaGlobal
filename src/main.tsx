import { Component, type ReactNode } from 'react';
import { createRoot } from 'react-dom/client';
import { writeSetting } from './config';
import App from './App';
import './index.css';

class Boundary extends Component<{ children: ReactNode }> {
  state = { failed: false };
  static getDerivedStateFromError() { return { failed: true }; }
  render() {
    if (!this.state.failed) return this.props.children;
    return <div className="empty-state h-full">
      <h1>Biblioteca Global</h1>
      <p>Se produjo un problema al iniciar el explorador. Puedes restablecer la conexión y la apariencia sin modificar tus archivos.</p>
      <button className="primary" onClick={() => {
        writeSetting('connection', null);
        writeSetting('appearance', null);
        location.reload();
      }}>Restablecer y volver a abrir</button>
    </div>;
  }
}

function start() {
  createRoot(document.getElementById('root')!).render(<Boundary><App/></Boundary>);
}

if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', start, { once: true });
else start();