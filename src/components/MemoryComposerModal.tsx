import React, { useEffect, useRef, useState } from 'react';
import {
  CheckCircle2,
  FileText,
  Image as ImageIcon,
  Loader2,
  Sparkles,
  Upload,
  Video,
  X,
} from 'lucide-react';
import { UserProfile } from '../types';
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

  const photoInputRef = useRef<HTMLInputElement>(null);
  const videoInputRef = useRef<HTMLInputElement>(null);
  const textareaRef = useRef<HTMLTextAreaElement>(null);

  useEffect(() => {
    return () => {
      if (previewUrl) {
        URL.revokeObjectURL(previewUrl);
      }
    };
  }, [previewUrl]);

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
    <div className="bg-white border border-[#EFE4E7] rounded-3xl w-full max-w-2xl overflow-hidden shadow-sm">
      {/* Header */}
      <div className="px-6 py-5 border-b border-[#F2E4E8] flex items-center justify-between gap-4">
        <div>
          <p className="text-xs uppercase tracking-[0.18em] text-[#C59B57] font-semibold">
            Nova Recordação
          </p>
          <h2 className="font-editorial text-2xl sm:text-3xl font-semibold text-[#23151B]">
            Guardar uma memória
          </h2>
        </div>

        {isModal && onClose && (
          <button
            type="button"
            onClick={onClose}
            aria-label="Fechar"
            className="min-h-[44px] min-w-[44px] rounded-xl text-[#6E565F] hover:text-[#23151B] hover:bg-[#FAF1F3] flex items-center justify-center cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        )}
      </div>

      {/* Success Animation Overlay */}
      {publishedSuccess ? (
        <div className="p-10 text-center space-y-4">
          <div className="w-16 h-16 mx-auto rounded-full bg-[#FAF1F3] border border-[#E6D5B8] flex items-center justify-center text-[#6B1D36] transition-transform scale-105">
            <CheckCircle2 className="w-8 h-8" />
          </div>
          <h3 className="font-editorial text-3xl font-semibold text-[#23151B]">
            Memória guardada com amor ❤️
          </h3>
          <p className="text-sm text-[#6E565F]">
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
                className={`min-h-[44px] px-4 py-2 rounded-xl text-xs sm:text-sm font-medium inline-flex items-center gap-2 border transition-colors cursor-pointer ${
                  !previewKind
                    ? 'bg-[#6B1D36] text-white border-[#6B1D36]'
                    : 'bg-[#FDFBFA] text-[#23151B] border-[#E6D7DC] hover:bg-[#FAF1F3]'
                }`}
              >
                <FileText className="w-4 h-4" />
                <span className="whitespace-nowrap">Texto somente</span>
              </button>

              <button
                type="button"
                disabled={publishing}
                onClick={() => photoInputRef.current?.click()}
                className={`min-h-[44px] px-4 py-2 rounded-xl text-xs sm:text-sm font-medium inline-flex items-center gap-2 border transition-colors cursor-pointer ${
                  previewKind === 'image'
                    ? 'bg-[#6B1D36] text-white border-[#6B1D36]'
                    : 'bg-[#FDFBFA] text-[#23151B] border-[#E6D7DC] hover:bg-[#FAF1F3]'
                }`}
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
                className={`min-h-[44px] px-4 py-2 rounded-xl text-xs sm:text-sm font-medium inline-flex items-center gap-2 border transition-colors cursor-pointer ${
                  previewKind === 'video'
                    ? 'bg-[#6B1D36] text-white border-[#6B1D36]'
                    : 'bg-[#FDFBFA] text-[#23151B] border-[#E6D7DC] hover:bg-[#FAF1F3]'
                }`}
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
                  className="min-h-[44px] px-3 py-2 rounded-xl text-xs text-[#6E565F] hover:text-red-700 hover:bg-[#FAF1F3] inline-flex items-center gap-1.5 cursor-pointer"
                >
                  <X className="w-3.5 h-3.5" />
                  <span>Remover ficheiro</span>
                </button>
              )}
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-[#6E565F]">
              <span>
                Formato a guardar: <strong className="text-[#6B1D36] font-medium">{formatSummaryLabel}</strong>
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
              <div className="flex items-center justify-between text-xs text-[#6E565F]">
                <span className="uppercase tracking-wider font-semibold text-[#C59B57]">
                  Pré-visualização da memória
                </span>
                <button
                  type="button"
                  onClick={() => setShowPreviewStep(false)}
                  className="text-[#6B1D36] font-medium hover:underline cursor-pointer"
                >
                  Voltar a editar
                </button>
              </div>

              <div className="rounded-2xl border border-[#EFE4E7] overflow-hidden bg-[#FDFBFA]">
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
                          ? 'font-editorial text-2xl text-[#23151B] leading-snug whitespace-pre-wrap'
                          : 'text-sm text-[#23151B] leading-relaxed whitespace-pre-wrap'
                      }
                    >
                      {text.trim()}
                    </p>
                  </div>
                )}
              </div>
            </div>
          ) : (
            <div className="space-y-4">
              {/* Live Media Preview inside Editor */}
              {previewUrl && (
                <div className="rounded-2xl border border-[#EFE4E7] overflow-hidden bg-[#FAF1F3]">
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

              {/* Optional / Text-Only Input */}
              <div className="space-y-1.5">
                <div className="flex items-center justify-between text-xs text-[#6E565F]">
                  <label htmlFor="memory-text" className="inline-flex items-center gap-1.5 font-medium text-[#23151B]">
                    <FileText className="w-3.5 h-3.5 text-[#6B1D36]" />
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
                  className="w-full p-4 rounded-2xl bg-[#FDFBFA] border border-[#E6D7DC] text-sm text-[#23151B] placeholder:text-[#A48E96] focus:outline-none focus:border-[#6B1D36] focus:ring-2 focus:ring-[#6B1D36]/15 resize-none"
                />
              </div>
            </div>
          )}

          {/* Upload Progress */}
          {publishing && selectedFile && (
            <div className="space-y-1.5">
              <div className="flex items-center justify-between text-xs text-[#6E565F]">
                <span className="inline-flex items-center gap-1.5">
                  <Upload className="w-3.5 h-3.5 text-[#6B1D36]" />
                  <span>A enviar para o Firebase Storage...</span>
                </span>
                <span className="tabular-nums font-medium">{uploadProgress}%</span>
              </div>
              <div className="w-full h-2 rounded-full bg-[#FAF1F3] overflow-hidden">
                <div
                  className="h-full bg-[#6B1D36] transition-all duration-150"
                  style={{ width: `${uploadProgress}%` }}
                />
              </div>
            </div>
          )}

          {error && (
            <div className="p-3.5 rounded-2xl bg-[#FAF1F3] border border-[#E7C6D0] text-xs sm:text-sm text-[#6B1D36]">
              {error}
            </div>
          )}

          {/* Action Buttons */}
          <div className="flex flex-col-reverse sm:flex-row sm:items-center justify-between gap-3 pt-2 border-t border-[#F2E4E8]">
            <button
              type="button"
              disabled={!canSubmit || publishing}
              onClick={() => setShowPreviewStep(!showPreviewStep)}
              className="min-h-[44px] px-4 py-2.5 rounded-xl border border-[#E6D7DC] bg-white hover:bg-[#FAF1F3] disabled:opacity-40 text-xs sm:text-sm font-medium text-[#23151B] inline-flex items-center justify-center gap-2 transition-colors cursor-pointer"
            >
              <Sparkles className="w-4 h-4 text-[#C59B57]" />
              <span>{showPreviewStep ? 'Editar' : 'Pré-visualizar'}</span>
            </button>

            <button
              type="button"
              disabled={!canSubmit || publishing}
              onClick={handlePublish}
              className="min-h-[48px] px-6 py-3 rounded-xl bg-[#6B1D36] hover:bg-[#531428] disabled:opacity-45 text-white text-sm font-medium inline-flex items-center justify-center gap-2 transition-colors cursor-pointer"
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

  if (!isModal) {
    return <div className="flex justify-center">{content}</div>;
  }

  return (
    <div
      className="fixed inset-0 z-50 bg-black/50 backdrop-blur-sm flex items-end sm:items-center justify-center p-0 sm:p-4 overflow-y-auto"
      role="dialog"
      aria-modal="true"
      aria-label="Guardar uma memória"
    >
      <div className="w-full max-w-2xl sm:my-8">{content}</div>
    </div>
  );
};
