import { Component, type ReactNode } from 'react';

export default class ErrorBoundary extends Component<{ children: ReactNode; resetKey?: string }, { error: Error | null }> {
  state = { error: null as Error | null };
  static getDerivedStateFromError(error: Error) { return { error }; }
  componentDidUpdate(prev: { resetKey?: string }) {
    if (prev.resetKey !== this.props.resetKey && this.state.error) this.setState({ error: null });
  }
  render() {
    if (!this.state.error) return this.props.children;
    return (
      <div className="page pad">
        <h2>Algo ha fallado en esta pantalla</h2>
        <p className="muted">Tus datos están a salvo. Prueba a volver atrás o recargar la página.</p>
        <pre className="research-text small">{this.state.error.message}</pre>
        <button className="btn" onClick={() => this.setState({ error: null })}>Reintentar</button>{' '}
        <button className="btn" onClick={() => location.reload()}>Recargar</button>
      </div>
    );
  }
}
