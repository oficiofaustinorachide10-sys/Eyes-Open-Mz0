import React, { useEffect, useRef, useState } from 'react';
import {
  CheckCircle2,
  FileText,
  HardDrive,
  Image as ImageIcon,
  Loader2,
  Sparkles,
  Upload,
  Video,
  X,
} from 'lucide-react';
import { UserProfile } from '../types';
import {
  connectGoogleDriveSession,
  subscribeDriveTokenStatus,
} from '../lib/authService';
import {
  createMemoryPost,
  inferMediaFileMeta,
  MAX_MEDIA_BYTES,
  MAX_TEXT_LENGTH,
} from '../lib/db';
import { formatUserErrorMessage } from '../lib/errorHandler';

interface MemoryComposerModalProps {
  currentUser: UserProfile;
  isModal?: boolean;
  onClose?: () => void;
  onPublished?: () => void;
}

function formatFileSizePt(bytes: number): string {
  if (bytes < 1024 * 1024) {
    return `${Math.max(1, Math.round(bytes / 1024))} KB`;
  }
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

export const MemoryComposerModal: React.FC<MemoryComposerModalProps> = ({
  currentUser,
  isModal = true,
  onClose,
  onPublished,
}) => {
  const [text, setText] = useState('');
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [previewKind, setPreviewKind] = useState<'image' | 'video' | null>(null);
  const [showPreviewStep, setShowPreviewStep] = useState(false);

  const [uploadProgress, setUploadProgress] = useState<number>(0);
  const [publishing, setPublishing] = useState(false);
  const [publishedSuccess, setPublishedSuccess] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [driveConnected, setDriveConnected] = useState(false);
  const [connectingDrive, setConnectingDrive] = useState(false);

  const photoInputRef = useRef<HTMLInputElement>(null);
  const videoInputRef = useRef<HTMLInputElement>(null);
  const textareaRef = useRef<HTMLTextAreaElement>(null);

  useEffect(() => {
    return subscribeDriveTokenStatus(setDriveConnected);
  }, []);

  useEffect(() => {
    return () => {
      if (previewUrl) {
        URL.revokeObjectURL(previewUrl);
      }
    };
  }, [previewUrl]);

  const handleConnectDrive = async () => {
    if (connectingDrive) return;
    setError(null);
    setConnectingDrive(true);
    try {
      await connectGoogleDriveSession();
    } catch (err: unknown) {
      setError(
        formatUserErrorMessage(
          err,
          'Não foi possível ligar o Google Drive. Permita a janela de início de sessão e tente novamente.'
        )
      );
    } finally {
      setConnectingDrive(false);
    }
  };

  const handleFilePicked = (e: React.ChangeEvent<HTMLInputElement>, expectedKind: 'image' | 'video') => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;

    setError(null);
    if (file.size > MAX_MEDIA_BYTES) {
      setError('O ficheiro seleccionado ultrapassa o limite máximo de 50 MB.');
      return;
    }

    const mediaMeta = inferMediaFileMeta(file);
    if (expectedKind === 'image' && (!mediaMeta || mediaMeta.kind !== 'image')) {
      setError('Por favor, seleccione uma fotografia válida.');
      return;
    }

    if (expectedKind === 'video' && (!mediaMeta || mediaMeta.kind !== 'video')) {
      setError('Por favor, seleccione um ficheiro de vídeo válido.');
      return;
    }

    if (previewUrl) {
      URL.revokeObjectURL(previewUrl);
    }

    const nextUrl = URL.createObjectURL(file);
    setSelectedFile(file);
    setPreviewUrl(nextUrl);
    setPreviewKind(expectedKind);
    setShowPreviewStep(false);
  };

  const clearSelectedFile = () => {
    if (previewUrl) {
      URL.revokeObjectURL(previewUrl);
    }
    setSelectedFile(null);
    setPreviewUrl(null);
    setPreviewKind(null);
  };

  const handleSwitchToTextOnly = () => {
    if (publishing) return;
    setError(null);
    clearSelectedFile();
    setShowPreviewStep(false);
    setTimeout(() => {
      textareaRef.current?.focus();
    }, 20);
  };

  const hasText = text.trim().length > 0;
  const canSubmit = Boolean(selectedFile || hasText);

  const formatSummaryLabel = previewKind === 'image'
    ? (hasText ? 'Imagem + Texto' : 'Fotografia')
    : previewKind === 'video'
      ? (hasText ? 'Vídeo + Texto' : 'Vídeo')
      : 'Texto somente';

  const handlePublish = async () => {
    if (!canSubmit || publishing) return;
    setError(null);
    setPublishing(true);
    setUploadProgress(0);

    try {
      await createMemoryPost({
        author: currentUser,
        text,
        file: selectedFile,
        onProgress: setUploadProgress,
      });

      setPublishedSuccess(true);
      setTimeout(() => {
        setText('');
        clearSelectedFile();
        setShowPreviewStep(false);
        setPublishedSuccess(false);
        setUploadProgress(0);
        if (onPublished) onPublished();
        if (onClose) onClose();
      }, 1100);
    } catch (err: unknown) {
      setError(
        formatUserErrorMessage(err, 'Não foi possível guardar esta memória. Tente novamente.')
      );
    } finally {
      setPublishing(false);
    }
  };

  const content = (
    <div className="va-surface-card w-full max-w-2xl overflow-hidden">
      {/* Header */}
      <div
        className="px-6 py-5 border-b flex items-center justify-between gap-4"
        style={{ borderColor: 'var(--va-border)' }}
      >
        <div>
          <p className="text-xs uppercase tracking-[0.18em] font-semibold" style={{ color: 'var(--va-gold)' }}>
            Nova Recordação
          </p>
          <h2 className="font-editorial text-2xl sm:text-3xl font-semibold" style={{ color: 'var(--va-text)' }}>
            Guardar uma memória
          </h2>
        </div>

        {isModal && onClose && (
          <button
            type="button"
            onClick={onClose}
            aria-label="Fechar"
            className="min-h-[44px] min-w-[44px] rounded-xl flex items-center justify-center cursor-pointer"
            style={{ color: 'var(--va-text-muted)' }}
          >
            <X className="w-5 h-5" />
          </button>
        )}
      </div>

      {/* Success Animation Overlay */}
      {publishedSuccess ? (
        <div className="p-10 text-center space-y-4">
          <div
            className="w-16 h-16 mx-auto rounded-full border flex items-center justify-center scale-105"
            style={{
              backgroundColor: 'var(--va-accent-soft)',
              borderColor: 'var(--va-gold)',
              color: 'var(--va-accent)',
            }}
          >
            <CheckCircle2 className="w-8 h-8" />
          </div>
          <h3 className="font-editorial text-3xl font-semibold" style={{ color: 'var(--va-text)' }}>
            Memória guardada com amor ❤️
          </h3>
          <p className="text-sm" style={{ color: 'var(--va-text-muted)' }}>
            A vossa recordação já está no mural de 24 horas e será preservada para sempre.
          </p>
        </div>
      ) : (
        <div className="p-6 space-y-5">
          {/* Mode / Media Pickers */}
          <div className="space-y-2.5">
            <div className="flex flex-wrap items-center gap-2.5">
              <input
                ref={photoInputRef}
                type="file"
                accept="image/*,.heic,.heif,.webp,.jpg,.jpeg,.png"
                className="hidden"
                onChange={(e) => handleFilePicked(e, 'image')}
              />
              <input
                ref={videoInputRef}
                type="file"
                accept="video/*,.mp4,.mov,.webm,.m4v,.3gp,.mkv"
                className="hidden"
                onChange={(e) => handleFilePicked(e, 'video')}
              />

              <button
                type="button"
                disabled={publishing}
                onClick={handleSwitchToTextOnly}
                className="min-h-[44px] px-4 py-2 rounded-2xl text-xs sm:text-sm font-medium inline-flex items-center gap-2 border transition-colors cursor-pointer"
                style={
                  !previewKind
                    ? {
                        backgroundColor: 'var(--va-accent)',
                        color: 'var(--va-accent-fg)',
                        borderColor: 'var(--va-accent)',
                      }
                    : {
                        backgroundColor: 'var(--va-surface-soft)',
                        color: 'var(--va-text)',
                        borderColor: 'var(--va-border)',
                      }
                }
              >
                <FileText className="w-4 h-4" />
                <span className="whitespace-nowrap">Texto somente</span>
              </button>

              <button
                type="button"
                disabled={publishing}
                onClick={() => photoInputRef.current?.click()}
                className="min-h-[44px] px-4 py-2 rounded-2xl text-xs sm:text-sm font-medium inline-flex items-center gap-2 border transition-colors cursor-pointer"
                style={
                  previewKind === 'image'
                    ? {
                        backgroundColor: 'var(--va-accent)',
                        color: 'var(--va-accent-fg)',
                        borderColor: 'var(--va-accent)',
                      }
                    : {
                        backgroundColor: 'var(--va-surface-soft)',
                        color: 'var(--va-text)',
                        borderColor: 'var(--va-border)',
                      }
                }
              >
                <ImageIcon className="w-4 h-4" />
                <span className="whitespace-nowrap">
                  {previewKind === 'image' ? 'Trocar fotografia' : 'Fotografia'}
                </span>
              </button>

              <button
                type="button"
                disabled={publishing}
                onClick={() => videoInputRef.current?.click()}
                className="min-h-[44px] px-4 py-2 rounded-2xl text-xs sm:text-sm font-medium inline-flex items-center gap-2 border transition-colors cursor-pointer"
                style={
                  previewKind === 'video'
                    ? {
                        backgroundColor: 'var(--va-accent)',
                        color: 'var(--va-accent-fg)',
                        borderColor: 'var(--va-accent)',
                      }
                    : {
                        backgroundColor: 'var(--va-surface-soft)',
                        color: 'var(--va-text)',
                        borderColor: 'var(--va-border)',
                      }
                }
              >
                <Video className="w-4 h-4" />
                <span className="whitespace-nowrap">
                  {previewKind === 'video' ? 'Trocar vídeo' : 'Vídeo'}
                </span>
              </button>

              {selectedFile && (
                <button
                  type="button"
                  disabled={publishing}
                  onClick={clearSelectedFile}
                  className="min-h-[44px] px-3 py-2 rounded-2xl text-xs hover:text-red-500 inline-flex items-center gap-1.5 cursor-pointer"
                  style={{ color: 'var(--va-text-muted)' }}
                >
                  <X className="w-3.5 h-3.5" />
                  <span>Remover ficheiro</span>
                </button>
              )}
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2 text-xs" style={{ color: 'var(--va-text-muted)' }}>
              <span>
                Formato a guardar: <strong className="font-medium" style={{ color: 'var(--va-accent)' }}>{formatSummaryLabel}</strong>
              </span>
              {selectedFile && (
                <span className="truncate max-w-[260px] tabular-nums">
                  {selectedFile.name} · {formatFileSizePt(selectedFile.size)}
                </span>
              )}
            </div>
          </div>

          {/* Preview or Editor */}
          {showPreviewStep ? (
            <div className="space-y-4">
              <div className="flex items-center justify-between text-xs" style={{ color: 'var(--va-text-muted)' }}>
                <span className="uppercase tracking-wider font-semibold" style={{ color: 'var(--va-gold)' }}>
                  Pré-visualização da memória
                </span>
                <button
                  type="button"
                  onClick={() => setShowPreviewStep(false)}
                  className="font-medium hover:underline cursor-pointer"
                  style={{ color: 'var(--va-accent)' }}
                >
                  Voltar a editar
                </button>
              </div>

              <div
                className="rounded-2xl border overflow-hidden"
                style={{ backgroundColor: 'var(--va-surface-soft)', borderColor: 'var(--va-border)' }}
              >
                {previewUrl && previewKind === 'image' && (
                  <img
                    src={previewUrl}
                    alt="Pré-visualização"
                    className="w-full max-h-[380px] object-cover"
                  />
                )}
                {previewUrl && previewKind === 'video' && (
                  <video
                    src={previewUrl}
                    controls
                    playsInline
                    className="w-full max-h-[380px] bg-black"
                  />
                )}
                {text.trim() && (
                  <div className="p-5">
                    <p
                      className={
                        !previewUrl
                          ? 'font-editorial text-2xl leading-snug whitespace-pre-wrap'
                          : 'text-sm leading-relaxed whitespace-pre-wrap'
                      }
                      style={{ color: 'var(--va-text)' }}
                    >
                      {text.trim()}
                    </p>
                  </div>
                )}
              </div>
            </div>
          ) : (
            <div className="space-y-4">
              {previewUrl && (
                <div
                  className="rounded-2xl border overflow-hidden"
                  style={{ backgroundColor: 'var(--va-surface-soft)', borderColor: 'var(--va-border)' }}
                >
                  {previewKind === 'image' ? (
                    <img
                      src={previewUrl}
                      alt="Pré-visualização"
                      className="w-full max-h-[320px] object-cover"
                    />
                  ) : (
                    <video
                      src={previewUrl}
                      controls
                      playsInline
                      className="w-full max-h-[320px] bg-black"
                    />
                  )}
                </div>
              )}

              <div className="space-y-1.5">
                <div className="flex items-center justify-between text-xs" style={{ color: 'var(--va-text-muted)' }}>
                  <label htmlFor="memory-text" className="inline-flex items-center gap-1.5 font-medium" style={{ color: 'var(--va-text)' }}>
                    <FileText className="w-3.5 h-3.5" style={{ color: 'var(--va-accent)' }} />
                    <span>
                      {selectedFile
                        ? 'Texto ou legenda para acompanhar (opcional)'
                        : 'Escreva uma memória, carta ou pensamento'}
                    </span>
                  </label>
                  <span className="tabular-nums">
                    {text.length}/{MAX_TEXT_LENGTH}
                  </span>
                </div>

                <textarea
                  ref={textareaRef}
                  id="memory-text"
                  rows={selectedFile ? 3 : 5}
                  maxLength={MAX_TEXT_LENGTH}
                  value={text}
                  onChange={(e) => setText(e.target.value)}
                  disabled={publishing}
                  placeholder={
                    selectedFile
                      ? 'Se desejar, escreva uma história ou dedicatória para acompanhar (ou publique só o ficheiro)...'
                      : 'Escreva aqui a vossa memória em texto para guardar para sempre...'
                  }
                  className="w-full p-4 rounded-2xl border text-sm focus:outline-none resize-none"
                  style={{
                    backgroundColor: 'var(--va-surface-soft)',
                    borderColor: 'var(--va-border)',
                    color: 'var(--va-text)',
                  }}
                />
              </div>
            </div>
          )}

          {/* Google Drive Connection Notice when media selected and Drive token not yet active */}
          {selectedFile && !driveConnected && !publishing && (
            <div
              className="p-3.5 rounded-2xl border flex flex-col sm:flex-row sm:items-center justify-between gap-3"
              style={{
                backgroundColor: 'var(--va-surface-soft)',
                borderColor: 'var(--va-border)',
              }}
            >
              <div className="flex items-start gap-2.5 text-xs leading-relaxed" style={{ color: 'var(--va-text-muted)' }}>
                <HardDrive className="w-4 h-4 shrink-0 mt-0.5" style={{ color: 'var(--va-accent)' }} />
                <span>
                  Ligue a sua conta Google Drive para guardar esta {previewKind === 'video' ? 'gravação' : 'fotografia'} com segurança.
                </span>
              </div>
              <button
                type="button"
                disabled={connectingDrive}
                onClick={handleConnectDrive}
                className="min-h-[40px] px-4 rounded-xl border text-xs font-medium whitespace-nowrap inline-flex items-center justify-center gap-1.5 cursor-pointer shrink-0"
                style={{
                  backgroundColor: 'var(--va-surface)',
                  borderColor: 'var(--va-accent)',
                  color: 'var(--va-accent)',
                }}
              >
                {connectingDrive ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                ) : (
                  <HardDrive className="w-3.5 h-3.5" />
                )}
                <span>Ligar Google Drive</span>
              </button>
            </div>
          )}

          {/* Upload Progress */}
          {publishing && selectedFile && (
            <div className="space-y-1.5">
              <div className="flex items-center justify-between text-xs" style={{ color: 'var(--va-text-muted)' }}>
                <span className="inline-flex items-center gap-1.5">
                  <Upload className="w-3.5 h-3.5" style={{ color: 'var(--va-accent)' }} />
                  <span>A enviar para o Google Drive...</span>
                </span>
                <span className="tabular-nums font-medium">{uploadProgress}%</span>
              </div>
              <div className="w-full h-2 rounded-full overflow-hidden" style={{ backgroundColor: 'var(--va-surface-soft)' }}>
                <div
                  className="h-full transition-all duration-150"
                  style={{ width: `${uploadProgress}%`, backgroundColor: 'var(--va-accent)' }}
                />
              </div>
            </div>
          )}

          {error && (
            <div
              className="p-3.5 rounded-2xl border text-xs sm:text-sm"
              style={{
                backgroundColor: 'var(--va-surface-soft)',
                borderColor: 'var(--va-border-strong)',
                color: 'var(--va-accent)',
              }}
            >
              {error}
            </div>
          )}

          {/* Action Buttons */}
          <div
            className="flex flex-col-reverse sm:flex-row sm:items-center justify-between gap-3 pt-2 border-t"
            style={{ borderColor: 'var(--va-border)' }}
          >
            <button
              type="button"
              disabled={!canSubmit || publishing}
              onClick={() => setShowPreviewStep(!showPreviewStep)}
              className="min-h-[44px] px-4 py-2.5 rounded-2xl border disabled:opacity-40 text-xs sm:text-sm font-medium inline-flex items-center justify-center gap-2 transition-colors cursor-pointer"
              style={{
                backgroundColor: 'var(--va-surface)',
                borderColor: 'var(--va-border)',
                color: 'var(--va-text)',
              }}
            >
              <Sparkles className="w-4 h-4" style={{ color: 'var(--va-gold)' }} />
              <span>{showPreviewStep ? 'Editar' : 'Pré-visualizar'}</span>
            </button>

            <button
              type="button"
              disabled={!canSubmit || publishing}
              onClick={handlePublish}
              className="va-btn-primary min-h-[48px] px-6 py-3 rounded-2xl disabled:opacity-45 text-sm font-medium inline-flex items-center justify-center gap-2 cursor-pointer"
            >
              {publishing ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin" />
                  <span>A publicar memória...</span>
                </>
              ) : (
                <span>Publicar memória</span>
              )}
            </button>
          </div>
        </div>
      )}
    </div>
  );

  useEffect(() => {
    if (!isModal || !onClose) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !publishing) {
        onClose();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isModal, onClose, publishing]);

  if (!isModal) {
    return <div className="flex justify-center">{content}</div>;
  }

  return (
    <div
      onClick={(e) => {
        if (e.target === e.currentTarget && !publishing && onClose) {
          onClose();
        }
      }}
      className="fixed inset-0 z-50 bg-black/60 backdrop-blur-sm flex items-end sm:items-center justify-center p-0 sm:p-4 overflow-y-auto"
      role="dialog"
      aria-modal="true"
      aria-label="Guardar uma memória"
    >
      <div className="w-full max-w-2xl sm:my-8">{content}</div>
    </div>
  );
};
