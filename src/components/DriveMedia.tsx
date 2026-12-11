import React, { useEffect, useState } from 'react';
import { HardDrive, Loader2, Play } from 'lucide-react';
import {
  connectGoogleDriveSession,
  subscribeDriveTokenStatus,
} from '../lib/authService';
import {
  buildDriveImageFallbackUrl,
  extractGoogleDriveFileId,
  fetchDriveMediaBlobUrl,
} from '../lib/googleDrive';

interface DriveImageProps {
  src: string;
  storagePath?: string | null;
  alt: string;
  className?: string;
  style?: React.CSSProperties;
  fallbackLabel?: string;
}

export const DriveImage: React.FC<DriveImageProps> = ({
  src,
  storagePath,
  alt,
  className = '',
  style,
  fallbackLabel = 'Não foi possível carregar a fotografia.',
}) => {
  const fileId = extractGoogleDriveFileId(storagePath, src);
  const [driveConnected, setDriveConnected] = useState(false);
  const [resolvedSrc, setResolvedSrc] = useState(src);
  const [stage, setStage] = useState<'primary' | 'lh3' | 'blob' | 'failed'>('primary');
  const [loadingBlob, setLoadingBlob] = useState(false);

  useEffect(() => {
    return subscribeDriveTokenStatus(setDriveConnected);
  }, []);

  useEffect(() => {
    setResolvedSrc(src);
    setStage('primary');
    setLoadingBlob(false);
  }, [src, storagePath]);

  useEffect(() => {
    if (stage === 'failed' && driveConnected && fileId) {
      let cancelled = false;
      setLoadingBlob(true);
      fetchDriveMediaBlobUrl(fileId, false)
        .then((blobUrl) => {
          if (!cancelled) {
            setResolvedSrc(blobUrl);
            setStage('blob');
          }
        })
        .catch(() => {
          // keep failed state
        })
        .finally(() => {
          if (!cancelled) setLoadingBlob(false);
        });
      return () => {
        cancelled = true;
      };
    }
  }, [driveConnected, fileId, stage]);

  const handleImageError = async () => {
    if (!fileId) {
      setStage('failed');
      return;
    }

    if (stage === 'primary') {
      setStage('lh3');
      setResolvedSrc(buildDriveImageFallbackUrl(fileId));
      return;
    }

    if (stage === 'lh3' && driveConnected) {
      setStage('blob');
      setLoadingBlob(true);
      try {
        const blobUrl = await fetchDriveMediaBlobUrl(fileId, false);
        setResolvedSrc(blobUrl);
        return;
      } catch {
        setStage('failed');
      } finally {
        setLoadingBlob(false);
      }
      return;
    }

    setStage('failed');
  };

  if (stage === 'failed') {
    return (
      <div
        className={`flex flex-col items-center justify-center gap-2 p-4 text-center text-xs ${className}`}
        style={{
          backgroundColor: 'var(--va-surface-soft)',
          color: 'var(--va-text-muted)',
          ...style,
        }}
      >
        {loadingBlob ? (
          <Loader2 className="w-5 h-5 animate-spin" style={{ color: 'var(--va-accent)' }} />
        ) : (
          <span>{fallbackLabel}</span>
        )}
      </div>
    );
  }

  return (
    <img
      src={resolvedSrc}
      alt={alt}
      referrerPolicy="no-referrer"
      onError={handleImageError}
      className={className}
      style={style}
    />
  );
};

interface DriveVideoProps {
  src: string;
  storagePath?: string | null;
  className?: string;
  controls?: boolean;
  autoPlay?: boolean;
  muted?: boolean;
  playsInline?: boolean;
  preload?: 'none' | 'metadata' | 'auto';
  interactive?: boolean;
}

export const DriveVideo: React.FC<DriveVideoProps> = ({
  src,
  storagePath,
  className = '',
  controls = true,
  autoPlay = false,
  muted = false,
  playsInline = true,
  preload = 'metadata',
  interactive = true,
}) => {
  const fileId = extractGoogleDriveFileId(storagePath, src);
  const [driveConnected, setDriveConnected] = useState(false);
  const [videoSrc, setVideoSrc] = useState<string>(fileId ? '' : src);
  const [loading, setLoading] = useState<boolean>(Boolean(fileId));
  const [needsDriveAuth, setNeedsDriveAuth] = useState<boolean>(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  useEffect(() => {
    return subscribeDriveTokenStatus(setDriveConnected);
  }, []);

  useEffect(() => {
    let cancelled = false;
    setErrorMsg(null);

    if (!fileId) {
      setVideoSrc(src);
      setLoading(false);
      setNeedsDriveAuth(false);
      return;
    }

    if (!driveConnected) {
      setVideoSrc('');
      setLoading(false);
      setNeedsDriveAuth(true);
      return;
    }

    setLoading(true);
    setNeedsDriveAuth(false);
    fetchDriveMediaBlobUrl(fileId, false)
      .then((blobUrl) => {
        if (!cancelled) {
          setVideoSrc(blobUrl);
          setNeedsDriveAuth(false);
        }
      })
      .catch(() => {
        if (!cancelled) {
          setVideoSrc(src);
          setNeedsDriveAuth(true);
        }
      })
      .finally(() => {
        if (!cancelled) {
          setLoading(false);
        }
      });

    return () => {
      cancelled = true;
    };
  }, [fileId, src, driveConnected]);

  const handleConnectDriveAndPlay = async (e: React.MouseEvent) => {
    e.stopPropagation();
    if (!fileId || loading) return;
    setLoading(true);
    setErrorMsg(null);
    try {
      await connectGoogleDriveSession();
      const blobUrl = await fetchDriveMediaBlobUrl(fileId, false);
      setVideoSrc(blobUrl);
      setNeedsDriveAuth(false);
    } catch (err: any) {
      setErrorMsg(err?.message || 'Não foi possível ligar ao Google Drive.');
    } finally {
      setLoading(false);
    }
  };

  if (loading) {
    return (
      <div className={`w-full min-h-[240px] bg-[#12090D] flex flex-col items-center justify-center gap-2.5 text-white/80 text-xs ${className}`}>
        <Loader2 className="w-6 h-6 animate-spin" />
        <span>A carregar vídeo do Google Drive...</span>
      </div>
    );
  }

  if (fileId && needsDriveAuth) {
    if (!interactive) {
      return (
        <div className={`w-full min-h-[240px] bg-[#12090D] flex flex-col items-center justify-center gap-2 p-6 text-center text-white/85 ${className}`}>
          <Play className="w-8 h-8 opacity-80" />
          <p className="text-xs text-white/70">Vídeo guardado no Google Drive</p>
        </div>
      );
    }

    return (
      <div className={`w-full min-h-[260px] bg-[#12090D] flex flex-col items-center justify-center gap-3 p-6 text-center text-white ${className}`}>
        <HardDrive className="w-7 h-7 opacity-85" />
        <p className="text-sm font-medium max-w-sm">
          Ligue a sua sessão Google Drive para reproduzir este vídeo com segurança.
        </p>
        {errorMsg && <p className="text-xs text-red-300 max-w-sm">{errorMsg}</p>}
        <button
          type="button"
          onClick={handleConnectDriveAndPlay}
          className="va-btn-primary min-h-[44px] px-5 py-2.5 rounded-2xl text-xs sm:text-sm font-medium inline-flex items-center gap-2 cursor-pointer"
        >
          <Play className="w-4 h-4 fill-current" />
          <span>Ligar Google Drive e reproduzir</span>
        </button>
      </div>
    );
  }

  return (
    <video
      src={videoSrc}
      controls={controls}
      autoPlay={autoPlay}
      muted={muted}
      playsInline={playsInline}
      preload={preload}
      className={className}
    />
  );
};
