import React, { useMemo, useRef, useState } from 'react';
import { Camera, Check, Loader2, LogOut, ShieldCheck } from 'lucide-react';
import { MemoryPost, UserProfile } from '../types';
import { formatJoinDatePt } from '../lib/dateUtils';
import { inferMediaFileMeta, MAX_AVATAR_BYTES, MAX_BIO_LENGTH, updateOwnUserProfile } from '../lib/db';
import { formatUserErrorMessage } from '../lib/errorHandler';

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

  const fileInputRef = useRef<HTMLInputElement>(null);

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
      <div className="bg-white border border-[#EFE4E7] rounded-3xl p-6 sm:p-8 space-y-6">
        <div className="flex items-start justify-between gap-4">
          <div className="flex items-center gap-4">
            <div className="relative">
              {displayAvatar ? (
                <img
                  src={displayAvatar}
                  alt={expectedName}
                  referrerPolicy="no-referrer"
                  className="w-20 h-20 rounded-full object-cover border-2 border-[#E6D5B8]"
                />
              ) : (
                <div className="w-20 h-20 rounded-full bg-[#FAF1F3] border-2 border-[#E6D5B8] flex items-center justify-center font-editorial text-2xl font-semibold text-[#6B1D36]">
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
                    className="absolute -bottom-1 -right-1 w-9 h-9 rounded-full bg-[#6B1D36] text-white border-2 border-white flex items-center justify-center hover:bg-[#531428] cursor-pointer"
                  >
                    <Camera className="w-4 h-4" />
                  </button>
                </>
              )}
            </div>

            <div className="space-y-1">
              <p className="text-xs uppercase tracking-[0.18em] text-[#C59B57] font-semibold">
                {isMe ? 'O teu perfil' : 'O teu parceiro'}
              </p>
              <h3 className="font-editorial text-2xl sm:text-3xl font-semibold text-[#23151B]">
                {expectedName}
              </h3>
              <p className="text-xs text-[#6E565F] inline-flex items-center gap-1.5">
                <ShieldCheck className="w-3.5 h-3.5 text-[#6B1D36]" />
                <span>Identidade verificada</span>
              </p>
            </div>
          </div>
        </div>

        {/* Unboxed Profile Stats */}
        <div className="grid grid-cols-2 gap-4 py-4 border-y border-[#F2E4E8]">
          <div>
            <p className="text-xs text-[#6E565F]">Publicações</p>
            <p className="font-editorial text-3xl font-semibold text-[#6B1D36] tabular-nums">
              {postCount}
            </p>
          </div>
          <div>
            <p className="text-xs text-[#6E565F]">Entrada na plataforma</p>
            <p className="text-sm font-medium text-[#23151B] pt-1">
              {profile?.createdAt
                ? formatJoinDatePt(profile.createdAt.toMillis())
                : 'A aguardar primeiro acesso'}
            </p>
          </div>
        </div>

        {/* Bio & Edit (Only allowed for own profile, never changing identity) */}
        {isMe ? (
          editingBio ? (
            <form onSubmit={handleSaveProfile} className="space-y-3">
              <div className="flex items-center justify-between text-xs text-[#6E565F]">
                <label htmlFor="profile-bio" className="font-medium text-[#23151B]">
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
                className="w-full p-3.5 rounded-2xl bg-[#FDFBFA] border border-[#E6D7DC] text-sm text-[#23151B] focus:outline-none focus:border-[#6B1D36]"
              />
              {error && (
                <p className="text-xs text-red-700">{error}</p>
              )}
              <div className="flex items-center gap-2">
                <button
                  type="submit"
                  disabled={saving}
                  className="min-h-[44px] px-5 rounded-xl bg-[#6B1D36] hover:bg-[#531428] text-white text-xs font-medium inline-flex items-center gap-2 cursor-pointer"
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
                  className="min-h-[44px] px-4 rounded-xl border border-[#E6D7DC] text-xs font-medium text-[#6E565F] cursor-pointer"
                >
                  Cancelar
                </button>
              </div>
            </form>
          ) : (
            <div className="space-y-3">
              <p className="text-sm text-[#6E565F] leading-relaxed">
                {profile?.bio || 'Nenhuma nota pessoal adicionada ainda.'}
              </p>
              <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
                <button
                  type="button"
                  onClick={() => {
                    setBioInput(currentUser.bio || '');
                    setEditingBio(true);
                  }}
                  className="min-h-[44px] px-4 py-2 rounded-xl border border-[#EFE4E7] hover:bg-[#FAF1F3] text-xs font-medium text-[#6B1D36] cursor-pointer"
                >
                  Editar perfil pessoal
                </button>

                <button
                  type="button"
                  onClick={onLogout}
                  className="min-h-[44px] px-4 py-2 rounded-xl border border-[#EFE4E7] hover:bg-[#FAF1F3] text-xs font-medium text-[#6E565F] inline-flex items-center gap-2 cursor-pointer"
                >
                  <LogOut className="w-3.5 h-3.5" />
                  <span>Terminar sessão</span>
                </button>
              </div>
              {savedToast && (
                <p className="text-xs text-[#6B1D36] font-medium">
                  Perfil actualizado com sucesso. ❤️
                </p>
              )}
            </div>
          )
        ) : (
          <p className="text-sm text-[#6E565F] leading-relaxed">
            {profile
              ? profile.bio || 'Sem nota pessoal no momento.'
              : 'Alice ainda não concluiu a sua primeira entrada com o código de convite.'}
          </p>
        )}
      </div>
    );
  };

  return (
    <div className="space-y-8">
      <div className="space-y-2">
        <p className="text-xs uppercase tracking-[0.2em] text-[#C59B57] font-semibold">
          Os Participantes Exclusivos
        </p>
        <h2 className="font-editorial text-3xl sm:text-4xl font-semibold text-[#23151B]">
          Perfis de Ofício &amp; Alice
        </h2>
        <p className="text-sm text-[#6E565F]">
          Cada participante acede exclusivamente à sua própria conta Google e gere apenas o seu próprio perfil.
        </p>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {renderProfileCard('oficio', oficioProfile, 'Ofício Faustino Rachide', countsByRole.oficio)}
        {renderProfileCard('alice', aliceProfile, 'Alice Samuel Banda', countsByRole.alice)}
      </div>
    </div>
  );
};
