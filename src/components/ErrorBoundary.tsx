import React, { ErrorInfo, ReactNode } from 'react';
import { RefreshCw } from 'lucide-react';

interface Props {
  children: ReactNode;
}

interface State {
  hasError: boolean;
  errorMessage: string;
}

export class ErrorBoundary extends React.Component<Props, State> {
  state: State = {
    hasError: false,
    errorMessage: '',
  };

  constructor(props: Props) {
    super(props);
  }

  public static getDerivedStateFromError(error: Error): State {
    let readable = error.message || 'Ocorreu um erro inesperado.';
    try {
      const parsed = JSON.parse(readable);
      if (parsed && parsed.error) {
        readable = `Erro de permissão ou ligação (${parsed.operationType || 'firebase'}): ${parsed.error}`;
      }
    } catch {
      // keep original message
    }
    return { hasError: true, errorMessage: readable };
  }

  public componentDidCatch(error: Error, errorInfo: ErrorInfo) {
    console.error('VAMOS AMOR! ErrorBoundary:', error, errorInfo);
  }

  private handleReload = () => {
    (this as any).setState({ hasError: false, errorMessage: '' });
    window.location.reload();
  };

  public render() {
    if (this.state.hasError) {
      return (
        <div className="min-h-screen bg-[#FDFBFA] text-[#23151B] flex items-center justify-center p-6">
          <div className="max-w-md w-full bg-white border border-[#F2E4E8] rounded-3xl p-8 text-center space-y-5 shadow-sm">
            <p className="text-xs uppercase tracking-[0.2em] text-[#6B1D36] font-semibold">
              VAMOS AMOR!
            </p>
            <h1 className="font-editorial text-3xl font-semibold text-[#23151B]">
              Algo interrompeu este momento
            </h1>
            <p className="text-sm text-[#6E565F] leading-relaxed">
              {this.state.errorMessage}
            </p>
            <button
              onClick={this.handleReload}
              className="w-full min-h-[44px] py-3 px-6 rounded-xl bg-[#6B1D36] hover:bg-[#531428] text-white text-sm font-medium inline-flex items-center justify-center gap-2 transition-colors cursor-pointer"
            >
              <RefreshCw className="w-4 h-4" />
              <span>Tentar novamente</span>
            </button>
          </div>
        </div>
      );
    }

    return (this as any).props.children;
  }
}
