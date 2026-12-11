import {
  connectGoogleDriveSession,
  getDriveAccessToken,
  invalidateDriveAccessToken,
} from './authService';

const DRIVE_FILES_API = 'https://www.googleapis.com/drive/v3/files';
const DRIVE_UPLOAD_API = 'https://www.googleapis.com/upload/drive/v3/files';

const folderIdCache = new Map<string, string>();
const mediaBlobUrlCache = new Map<string, string>();

export const DRIVE_AUTH_REQUIRED_CODE = 'DRIVE_AUTH_REQUIRED';

export function extractGoogleDriveFileId(
  storagePath?: string | null,
  mediaURL?: string | null
): string | null {
  if (storagePath && storagePath.startsWith('gdrive:')) {
    const id = storagePath.slice('gdrive:'.length).trim();
    if (/^[a-zA-Z0-9_-]{10,120}$/.test(id)) {
      return id;
    }
  }

  if (mediaURL) {
    const queryMatch = mediaURL.match(/[?&]id=([a-zA-Z0-9_-]{10,120})/);
    if (queryMatch?.[1]) return queryMatch[1];

    const pathMatch = mediaURL.match(/\/d\/([a-zA-Z0-9_-]{10,120})/);
    if (pathMatch?.[1]) return pathMatch[1];
  }

  return null;
}

export function buildDriveImagePrimaryUrl(fileId: string, width = 1600): string {
  return `https://drive.google.com/thumbnail?id=${encodeURIComponent(fileId)}&sz=w${width}`;
}

export function buildDriveImageFallbackUrl(fileId: string, width = 1600): string {
  return `https://lh3.googleusercontent.com/d/${encodeURIComponent(fileId)}=w${width}`;
}

export function buildDriveVideoFallbackUrl(fileId: string): string {
  return `https://drive.google.com/uc?export=download&id=${encodeURIComponent(fileId)}`;
}

async function driveJsonRequest<T>(
  url: string,
  accessToken: string,
  init: RequestInit = {}
): Promise<T> {
  const res = await fetch(url, {
    ...init,
    headers: {
      Authorization: `Bearer ${accessToken}`,
      ...(init.headers || {}),
    },
  });

  if (res.status === 401) {
    invalidateDriveAccessToken();
    const err = new Error(
      'A ligação ao Google Drive expirou. Volte a autorizar o acesso ao Google Drive.'
    ) as Error & { code?: string; status?: number };
    err.code = DRIVE_AUTH_REQUIRED_CODE;
    err.status = 401;
    throw err;
  }

  if (!res.ok) {
    const bodyText = await res.text().catch(() => '');
    let message = `Erro no Google Drive (${res.status}).`;
    try {
      const parsed = JSON.parse(bodyText);
      if (parsed?.error?.message) {
        message = parsed.error.message;
      }
    } catch {
      // Keep default message
    }
    const err = new Error(message) as Error & { status?: number };
    err.status = res.status;
    throw err;
  }

  if (res.status === 204) {
    return {} as T;
  }
  return (await res.json()) as T;
}

async function findOrCreateFolder(
  accessToken: string,
  name: string,
  appPropKey: string,
  appPropVal: string,
  parentId?: string
): Promise<string> {
  const cacheKey = `${parentId || 'root'}:${appPropKey}:${appPropVal}`;
  const cached = folderIdCache.get(cacheKey);
  if (cached) return cached;

  const queryParts = [
    `mimeType = 'application/vnd.google-apps.folder'`,
    'trashed = false',
    `appProperties has { key='${appPropKey}' and value='${appPropVal}' }`,
  ];
  if (parentId) {
    queryParts.push(`'${parentId}' in parents`);
  }

  const searchUrl = `${DRIVE_FILES_API}?q=${encodeURIComponent(
    queryParts.join(' and ')
  )}&fields=files(id,name)&pageSize=1`;

  const searchRes = await driveJsonRequest<{ files?: Array<{ id: string; name: string }> }>(
    searchUrl,
    accessToken
  );

  if (searchRes.files && searchRes.files.length > 0 && searchRes.files[0].id) {
    folderIdCache.set(cacheKey, searchRes.files[0].id);
    return searchRes.files[0].id;
  }

  const createPayload: Record<string, unknown> = {
    name,
    mimeType: 'application/vnd.google-apps.folder',
    appProperties: {
      app: 'vamos_amor',
      [appPropKey]: appPropVal,
    },
  };
  if (parentId) {
    createPayload.parents = [parentId];
  }

  const created = await driveJsonRequest<{ id: string }>(
    `${DRIVE_FILES_API}?fields=id`,
    accessToken,
    {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(createPayload),
    }
  );

  folderIdCache.set(cacheKey, created.id);
  return created.id;
}

async function ensureTargetDriveFolder(
  accessToken: string,
  folder: 'memories' | 'avatars'
): Promise<string> {
  const rootId = await findOrCreateFolder(
    accessToken,
    'VAMOS AMOR!',
    'vamosAmorRoot',
    'true'
  );
  const subfolderName = folder === 'avatars' ? 'Perfis' : 'Memórias';
  return findOrCreateFolder(
    accessToken,
    subfolderName,
    'vamosAmorFolder',
    folder,
    rootId
  );
}

async function ensureValidAccessToken(): Promise<string> {
  const existing = getDriveAccessToken();
  if (existing) return existing;
  return connectGoogleDriveSession();
}

function uploadResumablePut(params: {
  uploadUrl: string;
  file: File;
  contentType: string;
  onProgress?: (pct: number) => void;
}): Promise<{ id: string }> {
  return new Promise((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    let settled = false;
    let lastLoaded = -1;
    let stallTimer: ReturnType<typeof setTimeout> | null = null;

    const clearStall = () => {
      if (stallTimer !== null) {
        clearTimeout(stallTimer);
        stallTimer = null;
      }
    };

    const resetStall = () => {
      clearStall();
      stallTimer = setTimeout(() => {
        if (settled) return;
        settled = true;
        try {
          xhr.abort();
        } catch {
          // ignore
        }
        reject(
          new Error(
            'O envio para o Google Drive demorou demasiado tempo sem resposta. Verifique a ligação e tente novamente.'
          )
        );
      }, 45000);
    };

    resetStall();

    xhr.upload.onprogress = (event) => {
      if (event.loaded !== lastLoaded) {
        lastLoaded = event.loaded;
        resetStall();
      }
      if (event.lengthComputable && event.total > 0 && params.onProgress) {
        const pct = Math.min(95, Math.round((event.loaded / event.total) * 95));
        params.onProgress(pct);
      }
    };

    xhr.onload = () => {
      if (settled) return;
      settled = true;
      clearStall();
      if (xhr.status >= 200 && xhr.status < 300) {
        try {
          const parsed = JSON.parse(xhr.responseText || '{}') as { id?: string };
          if (!parsed.id) {
            reject(new Error('O Google Drive não devolveu o identificador do ficheiro.'));
            return;
          }
          resolve({ id: parsed.id });
        } catch {
          reject(new Error('Resposta inválida do Google Drive após o envio.'));
        }
      } else if (xhr.status === 401) {
        invalidateDriveAccessToken();
        const err = new Error(
          'A autorização do Google Drive expirou. Tente novamente.'
        ) as Error & { code?: string };
        err.code = DRIVE_AUTH_REQUIRED_CODE;
        reject(err);
      } else {
        reject(
          new Error(
            `O Google Drive rejeitou o envio do ficheiro (${xhr.status}).`
          )
        );
      }
    };

    xhr.onerror = () => {
      if (settled) return;
      settled = true;
      clearStall();
      reject(new Error('Falha de rede ao enviar o ficheiro para o Google Drive.'));
    };

    xhr.onabort = () => {
      if (settled) return;
      settled = true;
      clearStall();
      reject(new Error('O envio para o Google Drive foi cancelado.'));
    };

    xhr.open('PUT', params.uploadUrl, true);
    xhr.setRequestHeader('Content-Type', params.contentType);
    xhr.send(params.file);
  });
}

async function uploadSingleAttempt(params: {
  accessToken: string;
  folder: 'memories' | 'avatars';
  postId?: string;
  file: File;
  contentType: string;
  onProgress?: (pct: number) => void;
}): Promise<{ publicUrl: string; storagePath: string; fileId: string }> {
  const folderId = await ensureTargetDriveFolder(params.accessToken, params.folder);
  const safeName =
    (params.file.name || 'memoria').replace(/[^\w.\-() ]+/g, '_').slice(0, 100) ||
    `memoria_${Date.now()}`;

  const metadata = {
    name: params.postId ? `${params.postId}_${safeName}` : `${Date.now()}_${safeName}`,
    mimeType: params.contentType,
    parents: [folderId],
    description: 'Guardado na plataforma privada VAMOS AMOR!',
    appProperties: {
      app: 'vamos_amor',
      folder: params.folder,
      postId: params.postId || '',
    },
  };

  const initRes = await fetch(
    `${DRIVE_UPLOAD_API}?uploadType=resumable&fields=id,name,mimeType`,
    {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${params.accessToken}`,
        'Content-Type': 'application/json; charset=UTF-8',
        'X-Upload-Content-Type': params.contentType,
        'X-Upload-Content-Length': String(params.file.size),
      },
      body: JSON.stringify(metadata),
    }
  );

  if (initRes.status === 401) {
    invalidateDriveAccessToken();
    const err = new Error('Autorização Google Drive expirada.') as Error & { code?: string };
    err.code = DRIVE_AUTH_REQUIRED_CODE;
    throw err;
  }

  if (!initRes.ok) {
    const details = await initRes.text().catch(() => '');
    console.error('Google Drive resumable init error:', initRes.status, details);
    throw new Error(
      `Não foi possível iniciar o envio para o Google Drive (${initRes.status}).`
    );
  }

  const uploadUrl = initRes.headers.get('Location');
  if (!uploadUrl) {
    throw new Error('O Google Drive não forneceu um endereço de envio válido.');
  }

  const uploaded = await uploadResumablePut({
    uploadUrl,
    file: params.file,
    contentType: params.contentType,
    onProgress: params.onProgress,
  });

  // Allow both partners (Ofício & Alice) to view the shared media link
  try {
    await driveJsonRequest(
      `${DRIVE_FILES_API}/${encodeURIComponent(uploaded.id)}/permissions`,
      params.accessToken,
      {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          role: 'reader',
          type: 'anyone',
        }),
      }
    );
  } catch (permErr) {
    console.warn('Could not set anyone-reader permission on Drive file:', permErr);
  }

  if (params.onProgress) {
    params.onProgress(100);
  }

  const isVideo = params.contentType.startsWith('video/');
  const publicUrl = isVideo
    ? buildDriveVideoFallbackUrl(uploaded.id)
    : buildDriveImagePrimaryUrl(
        uploaded.id,
        params.folder === 'avatars' ? 600 : 1600
      );

  return {
    publicUrl,
    storagePath: `gdrive:${uploaded.id}`,
    fileId: uploaded.id,
  };
}

export async function uploadFileToGoogleDrive(params: {
  folder: 'memories' | 'avatars';
  postId?: string;
  file: File;
  contentType: string;
  onProgress?: (pct: number) => void;
}): Promise<{ publicUrl: string; storagePath: string; fileId: string }> {
  let token = await ensureValidAccessToken();
  try {
    return await uploadSingleAttempt({
      ...params,
      accessToken: token,
    });
  } catch (err: any) {
    if (err?.code === DRIVE_AUTH_REQUIRED_CODE) {
      folderIdCache.clear();
      token = await connectGoogleDriveSession();
      return uploadSingleAttempt({
        ...params,
        accessToken: token,
      });
    }
    throw err;
  }
}

export async function fetchDriveMediaBlobUrl(
  fileId: string,
  connectIfMissing = false
): Promise<string> {
  const cached = mediaBlobUrlCache.get(fileId);
  if (cached) return cached;

  let token = getDriveAccessToken();
  if (!token) {
    if (!connectIfMissing) {
      const err = new Error('É necessário ligar o Google Drive para carregar este ficheiro.') as Error & {
        code?: string;
      };
      err.code = DRIVE_AUTH_REQUIRED_CODE;
      throw err;
    }
    token = await connectGoogleDriveSession();
  }

  const attemptFetch = async (bearer: string) => {
    const res = await fetch(
      `${DRIVE_FILES_API}/${encodeURIComponent(fileId)}?alt=media`,
      {
        headers: {
          Authorization: `Bearer ${bearer}`,
        },
      }
    );
    if (res.status === 401) {
      invalidateDriveAccessToken();
      const err = new Error('Autorização Google Drive expirada.') as Error & {
        code?: string;
      };
      err.code = DRIVE_AUTH_REQUIRED_CODE;
      throw err;
    }
    if (!res.ok) {
      throw new Error(`Não foi possível descarregar o ficheiro do Google Drive (${res.status}).`);
    }
    const blob = await res.blob();
    const objectUrl = URL.createObjectURL(blob);
    mediaBlobUrlCache.set(fileId, objectUrl);
    return objectUrl;
  };

  try {
    return await attemptFetch(token);
  } catch (err: any) {
    if (err?.code === DRIVE_AUTH_REQUIRED_CODE && connectIfMissing) {
      const freshToken = await connectGoogleDriveSession();
      return attemptFetch(freshToken);
    }
    throw err;
  }
}

export async function deleteGoogleDriveFile(storagePath: string): Promise<void> {
  const fileId = extractGoogleDriveFileId(storagePath);
  if (!fileId) return;

  const cachedBlob = mediaBlobUrlCache.get(fileId);
  if (cachedBlob) {
    URL.revokeObjectURL(cachedBlob);
    mediaBlobUrlCache.delete(fileId);
  }

  let token = getDriveAccessToken();
  if (!token) {
    token = await connectGoogleDriveSession();
  }

  const res = await fetch(`${DRIVE_FILES_API}/${encodeURIComponent(fileId)}`, {
    method: 'DELETE',
    headers: {
      Authorization: `Bearer ${token}`,
    },
  });

  if (res.status === 401) {
    invalidateDriveAccessToken();
    const freshToken = await connectGoogleDriveSession();
    const retryRes = await fetch(`${DRIVE_FILES_API}/${encodeURIComponent(fileId)}`, {
      method: 'DELETE',
      headers: {
        Authorization: `Bearer ${freshToken}`,
      },
    });
    if (!retryRes.ok && retryRes.status !== 404) {
      throw new Error(`Não foi possível remover o ficheiro no Google Drive (${retryRes.status}).`);
    }
    return;
  }

  if (!res.ok && res.status !== 404) {
    throw new Error(`Não foi possível remover o ficheiro no Google Drive (${res.status}).`);
  }
}
