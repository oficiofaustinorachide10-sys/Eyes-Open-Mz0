import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Camera, Check, HardDrive, Loader2, LogOut, ShieldCheck } from 'lucide-react';
import { MemoryPost, UserProfile } from '../types';
import { formatJoinDatePt } from '../lib/dateUtils';
import { connectGoogleDriveSession, subscribeDriveTokenStatus } from '../lib/authService';
import { inferMediaFileMeta, MAX_AVATAR_BYTES, MAX_BIO_LENGTH, updateOwnUserProfile } from '../lib/db';
import { formatUserErrorMessage } from '../lib/errorHandler';
import { DriveImage } from './DriveMedia';

interface ProfilesViewProps {
  currentUser: UserProfile;
  coupleUsers: UserProfile[];
  posts: MemoryPost[];
  onLogout: () => Promise<void>;
}

export const ProfilesView: React.FC<ProfilesViewProps> = ({
  currentUser,
  coupleUsers,
  posts,
  onLogout,
}) => {
  const [editingBio, setEditingBio] = useState(false);
  const [bioInput, setBioInput] = useState(currentUser.bio || '');
  const [avatarFile, setAvatarFile] = useState<File | null>(null);
  const [avatarPreview, setAvatarPreview] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [savedToast, setSavedToast] = useState(false);
  const [driveConnected, setDriveConnected] = useState(false);

  const fileInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    return subscribeDriveTokenStatus(setDriveConnected);
  }, []);

  const countsByRole = useMemo(() => {
    const unique = new Map<string, MemoryPost>();
    posts.forEach((p) => unique.set(p.postId, p));
    let oficio = 0;
    let alice = 0;
    unique.forEach((p) => {
      if (p.authorRole === 'oficio') oficio += 1;
      if (p.authorRole === 'alice') alice += 1;
    });
    return { oficio, alice };
  }, [posts]);

  const oficioProfile = coupleUsers.find((u) => u.role === 'oficio') || (currentUser.role === 'oficio' ? currentUser : null);
  const aliceProfile = coupleUsers.find((u) => u.role === 'alice') || (currentUser.role === 'alice' ? currentUser : null);

  const handleAvatarSelected = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setError(null);

    if (file.size > MAX_AVATAR_BYTES) {
      setError('A fotografia de perfil não pode ultrapassar 5 MB.');
      return;
    }
    const meta = inferMediaFileMeta(file);
    if (!meta || meta.kind !== 'image') {
      setError('Seleccione uma imagem válida.');
      return;
    }
    setAvatarFile(file);
    setAvatarPreview(URL.createObjectURL(file));
    setEditingBio(true);
  };

  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    if (saving) return;
    setSaving(true);
    setError(null);

    try {
      await updateOwnUserProfile({
        profile: currentUser,
        bio: bioInput,
        avatarFile,
      });
      setAvatarFile(null);
      setAvatarPreview(null);
      setEditingBio(false);
      setSavedToast(true);
      setTimeout(() => setSavedToast(false), 2500);
    } catch (err: unknown) {
      setError(formatUserErrorMessage(err, 'Não foi possível actualizar o perfil.'));
    } finally {
      setSaving(false);
    }
  };

  const renderProfileCard = (
    role: 'oficio' | 'alice',
    profile: UserProfile | null,
    expectedName: string,
    postCount: number
  ) => {
    const isMe = profile?.userId === currentUser.userId || currentUser.role === role;
    const displayAvatar =
      isMe && avatarPreview ? avatarPreview : profile?.photoURL || '';
    const initials = role === 'oficio' ? 'OF' : 'AB';

    return (
      <div className="va-surface-card p-6 sm:p-8 space-y-6">
        <div className="flex items-start justify-between gap-4">
          <div className="flex items-center gap-4">
            <div className="relative">
              {displayAvatar ? (
                avatarPreview && isMe ? (
                  <img
                    src={displayAvatar}
                    alt={expectedName}
                    referrerPolicy="no-referrer"
                    className="w-20 h-20 rounded-full object-cover border-2"
                    style={{ borderColor: 'var(--va-gold)' }}
                  />
                ) : (
                  <DriveImage
                    src={displayAvatar}
                    alt={expectedName}
                    className="w-20 h-20 rounded-full object-cover border-2"
                    style={{ borderColor: 'var(--va-gold)' }}
                  />
                )
              ) : (
                <div
                  className="w-20 h-20 rounded-full border-2 flex items-center justify-center font-editorial text-2xl font-semibold"
                  style={{
                    backgroundColor: 'var(--va-accent-soft)',
                    borderColor: 'var(--va-gold)',
                    color: 'var(--va-accent)',
                  }}
                >
                  {initials}
                </div>
              )}

              {isMe && (
                <>
                  <input
                    ref={fileInputRef}
                    type="file"
                    accept="image/*,.heic,.heif,.webp,.jpg,.jpeg,.png"
                    className="hidden"
                    onChange={handleAvatarSelected}
                  />
                  <button
                    type="button"
                    onClick={() => fileInputRef.current?.click()}
                    aria-label="Alterar fotografia de perfil"
                    className="absolute -bottom-1 -right-1 w-9 h-9 rounded-full border-2 border-white flex items-center justify-center cursor-pointer"
                    style={{
                      backgroundColor: 'var(--va-accent)',
                      color: 'var(--va-accent-fg)',
                    }}
                  >
                    <Camera className="w-4 h-4" />
                  </button>
                </>
              )}
            </div>

            <div className="space-y-1">
              <p className="text-xs uppercase tracking-[0.18em] font-semibold" style={{ color: 'var(--va-gold)' }}>
                {isMe ? 'O teu perfil' : 'O teu parceiro'}
              </p>
              <h3 className="font-editorial text-2xl sm:text-3xl font-semibold" style={{ color: 'var(--va-text)' }}>
                {expectedName}
              </h3>
              <p className="text-xs inline-flex items-center gap-1.5" style={{ color: 'var(--va-text-muted)' }}>
                <ShieldCheck className="w-3.5 h-3.5" style={{ color: 'var(--va-accent)' }} />
                <span>Identidade verificada</span>
              </p>
            </div>
          </div>
        </div>

        <div className="grid grid-cols-2 gap-4 py-4 border-y" style={{ borderColor: 'var(--va-border)' }}>
          <div>
            <p className="text-xs" style={{ color: 'var(--va-text-muted)' }}>Publicações</p>
            <p className="font-editorial text-3xl font-semibold tabular-nums" style={{ color: 'var(--va-accent)' }}>
              {postCount}
            </p>
          </div>
          <div>
            <p className="text-xs" style={{ color: 'var(--va-text-muted)' }}>Entrada na plataforma</p>
            <p className="text-sm font-medium pt-1" style={{ color: 'var(--va-text)' }}>
              {profile?.createdAt
                ? formatJoinDatePt(profile.createdAt.toMillis())
                : 'A aguardar primeiro acesso'}
            </p>
          </div>
        </div>

        {isMe ? (
          editingBio ? (
            <form onSubmit={handleSaveProfile} className="space-y-3">
              <div className="flex items-center justify-between text-xs" style={{ color: 'var(--va-text-muted)' }}>
                <label htmlFor="profile-bio" className="font-medium" style={{ color: 'var(--va-text)' }}>
                  Nota pessoal
                </label>
                <span className="tabular-nums">
                  {bioInput.length}/{MAX_BIO_LENGTH}
                </span>
              </div>
              <textarea
                id="profile-bio"
                rows={3}
                maxLength={MAX_BIO_LENGTH}
                value={bioInput}
                onChange={(e) => setBioInput(e.target.value)}
                placeholder="Escreva uma pequena dedicatória ou frase pessoal..."
                className="w-full p-3.5 rounded-2xl border text-sm focus:outline-none"
                style={{
                  backgroundColor: 'var(--va-surface-soft)',
                  borderColor: 'var(--va-border)',
                  color: 'var(--va-text)',
                }}
              />
              {avatarFile && !driveConnected && (
                <div
                  className="p-3 rounded-2xl border flex items-center justify-between gap-2 text-xs"
                  style={{
                    backgroundColor: 'var(--va-surface-soft)',
                    borderColor: 'var(--va-border)',
                    color: 'var(--va-text-muted)',
                  }}
                >
                  <span className="inline-flex items-center gap-1.5">
                    <HardDrive className="w-3.5 h-3.5" style={{ color: 'var(--va-accent)' }} />
                    <span>Ligue o Google Drive para guardar a foto.</span>
                  </span>
                  <button
                    type="button"
                    onClick={() => connectGoogleDriveSession().catch((err) => setError(formatUserErrorMessage(err, 'Erro ao ligar o Google Drive.')))}
                    className="px-3 py-1.5 rounded-xl border font-medium cursor-pointer"
                    style={{
                      backgroundColor: 'var(--va-surface)',
                      borderColor: 'var(--va-accent)',
                      color: 'var(--va-accent)',
                    }}
                  >
                    Ligar Drive
                  </button>
                </div>
              )}
              {error && (
                <p className="text-xs text-red-500">{error}</p>
              )}
              <div className="flex items-center gap-2">
                <button
                  type="submit"
                  disabled={saving}
                  className="va-btn-primary min-h-[44px] px-5 rounded-2xl text-xs font-medium inline-flex items-center gap-2 cursor-pointer"
                >
                  {saving ? <Loader2 className="w-4 h-4 animate-spin" /> : <Check className="w-4 h-4" />}
                  <span>Guardar alterações</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setEditingBio(false);
                    setBioInput(currentUser.bio || '');
                    setAvatarFile(null);
                    setAvatarPreview(null);
                  }}
                  className="min-h-[44px] px-4 rounded-2xl border text-xs font-medium cursor-pointer"
                  style={{ borderColor: 'var(--va-border)', color: 'var(--va-text-muted)' }}
                >
                  Cancelar
                </button>
              </div>
            </form>
          ) : (
            <div className="space-y-3">
              <p className="text-sm leading-relaxed" style={{ color: 'var(--va-text-muted)' }}>
                {profile?.bio || 'Nenhuma nota pessoal adicionada ainda.'}
              </p>
              <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
                <button
                  type="button"
                  onClick={() => {
                    setBioInput(currentUser.bio || '');
                    setEditingBio(true);
                  }}
                  className="min-h-[44px] px-4 py-2 rounded-2xl border text-xs font-medium cursor-pointer"
                  style={{
                    backgroundColor: 'var(--va-surface)',
                    borderColor: 'var(--va-border)',
                    color: 'var(--va-accent)',
                  }}
                >
                  Editar perfil pessoal
                </button>

                <button
                  type="button"
                  onClick={onLogout}
                  className="min-h-[44px] px-4 py-2 rounded-2xl border text-xs font-medium inline-flex items-center gap-2 cursor-pointer"
                  style={{
                    backgroundColor: 'var(--va-surface)',
                    borderColor: 'var(--va-border)',
                    color: 'var(--va-text-muted)',
                  }}
                >
                  <LogOut className="w-3.5 h-3.5" />
                  <span>Terminar sessão</span>
                </button>
              </div>
              {savedToast && (
                <p className="text-xs font-medium" style={{ color: 'var(--va-accent)' }}>
                  Perfil actualizado com sucesso. ❤️
                </p>
              )}
            </div>
          )
        ) : (
          <p className="text-sm leading-relaxed" style={{ color: 'var(--va-text-muted)' }}>
            {profile
              ? profile.bio || 'Sem nota pessoal no momento.'
              : 'Alice ainda não concluiu a sua primeira entrada na plataforma.'}
          </p>
        )}
      </div>
    );
  };

  return (
    <div className="space-y-8">
      <section className="va-glass-card p-6 sm:p-8 space-y-2">
        <p className="text-xs uppercase tracking-[0.2em] font-semibold" style={{ color: 'var(--va-gold)' }}>
          Os Participantes Exclusivos
        </p>
        <h2 className="font-editorial text-3xl sm:text-4xl font-semibold" style={{ color: 'var(--va-text)' }}>
          Perfis de Ofício &amp; Alice
        </h2>
        <p className="text-sm" style={{ color: 'var(--va-text-muted)' }}>
          Cada participante acede exclusivamente à sua própria conta Google e gere apenas o seu próprio perfil.
        </p>
      </section>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {renderProfileCard('oficio', oficioProfile, 'Ofício Faustino Rachide', countsByRole.oficio)}
        {renderProfileCard('alice', aliceProfile, 'Alice Samuel Banda', countsByRole.alice)}
      </div>
    </div>
  );
};
