import { Component, ErrorInfo, ReactNode } from 'react';
import { AlertTriangle, RefreshCw, Trash2 } from 'lucide-react';
import { clearAutosave } from '../engine/virtualState';

interface ErrorBoundaryProps {
  children: ReactNode;
}

interface ErrorBoundaryState {
  hasError: boolean;
  errorMessage: string;
}

export default class ErrorBoundary extends Component<
  ErrorBoundaryProps,
  ErrorBoundaryState
> {
  public state: ErrorBoundaryState = {
    hasError: false,
    errorMessage: '',
  };

  public static getDerivedStateFromError(error: Error): ErrorBoundaryState {
    return {
      hasError: true,
      errorMessage: error?.message || 'Error inesperado de renderizado.',
    };
  }

  public componentDidCatch(error: Error, errorInfo: ErrorInfo): void {
    console.error('[FISIOS ErrorBoundary]', error, errorInfo.componentStack);
  }

  private handleReload = (): void => {
    window.location.reload();
  };

  private handleResetState = (): void => {
    clearAutosave();
    try {
      if (typeof window !== 'undefined' && window.localStorage) {
        const keysToRemove: string[] = [];
        for (let i = 0; i < window.localStorage.length; i += 1) {
          const key = window.localStorage.key(i);
          if (key && key.toLowerCase().startsWith('fisios')) {
            keysToRemove.push(key);
          }
        }
        for (const key of keysToRemove) {
          window.localStorage.removeItem(key);
        }
      }
    } catch {
      // Storage may be blocked in private mode; continue with reload.
    }
    window.location.reload();
  };

  public render(): ReactNode {
    if (!this.state.hasError) {
      return this.props.children;
    }

    return (
      <main
        role="alert"
        data-testid="error-boundary-fallback"
        className="min-h-screen w-full bg-[#171923] text-[#E9EFF7] flex items-center justify-center p-4 font-mono-ui"
      >
        <section className="max-w-lg w-full pixel-panel border-[#E85656] bg-[#1F2433] p-6 space-y-4">
          <div className="flex items-start gap-3">
            <AlertTriangle
              className="w-6 h-6 text-[#F2B84B] shrink-0 mt-0.5"
              aria-hidden="true"
            />
            <div className="space-y-1 min-w-0">
              <h1 className="font-pixel text-sm text-[#E9EFF7]">
                Se produjo un fallo en FISIOS · Auditoría N0
              </h1>
              <p className="text-xs text-[#CFD9E8] leading-relaxed">
                La interfaz se detuvo de forma segura para evitar perder el
                control de la sesión. Puedes recargar la aplicación o reiniciar
                el estado guardado si los datos locales están dañados.
              </p>
            </div>
          </div>

          {this.state.errorMessage && (
            <div className="bg-[#171923] border border-[#343C54] px-3 py-2 text-[11px] text-[#F2B84B] break-words">
              Detalle técnico: {this.state.errorMessage}
            </div>
          )}

          <div className="flex flex-wrap items-center gap-2.5 pt-1">
            <button
              type="button"
              onClick={this.handleReload}
              className="pixel-btn inline-flex items-center gap-2 px-3.5 py-2 bg-[#3FB892] text-[#171923] hover:bg-[#E9EFF7] font-pixel text-[11px] cursor-pointer"
            >
              <RefreshCw className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Recargar aplicación</span>
            </button>

            <button
              type="button"
              onClick={this.handleResetState}
              className="pixel-btn inline-flex items-center gap-2 px-3.5 py-2 bg-[#9E3232] text-[#E9EFF7] hover:bg-[#E85656] font-pixel text-[11px] cursor-pointer"
            >
              <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Reiniciar estado corrupto</span>
            </button>
          </div>
        </section>
      </main>
    );
  }
}
