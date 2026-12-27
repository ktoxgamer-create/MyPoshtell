import { Camera, ImagePlus, LoaderCircle, Trash2, UserRoundPen, X } from 'lucide-react';
import { useRef, useState, type ChangeEvent } from 'react';
import { Link } from 'react-router';
import type { Me } from '../../../shared/types.ts';
import { errorMessage, post } from '../api.ts';
import { useSession } from '../session.tsx';
import { useToast } from '../toast.tsx';
import { canEditDetails } from './StayFields.tsx';

/** A person's profile picture, or the first letter of their name when they have none. */
export function Avatar({ name, src, className = 'avatar' }: { name: string; src?: string | null; className?: string }) {
  return src ? (
    <img className={`${className} avatar-img`} src={src} alt="" />
  ) : (
    <span className={className} aria-hidden>
      {name.slice(0, 1).toUpperCase()}
    </span>
  );
}

const SIZE = 320;

/** Crops the middle square of a photo and shrinks it to a small JPEG data: URL. */
async function shrinkPhoto(file: File): Promise<string> {
  const bitmap = await createImageBitmap(file).catch(() => {
    throw new Error("That file isn't a picture the app can open.");
  });
  const side = Math.min(bitmap.width, bitmap.height);
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = Math.min(SIZE, side);
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = '#fff'; // transparent PNGs get a white background, not black
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.drawImage(bitmap, (bitmap.width - side) / 2, (bitmap.height - side) / 2, side, side, 0, 0, canvas.width, canvas.height);
  bitmap.close();
  return canvas.toDataURL('image/jpeg', 0.85);
}

/** Choosing, changing and removing your own profile picture. */
export function useProfilePhoto() {
  const { user, setUser } = useSession();
  const toast = useToast();
  const input = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false);

  async function save(image: string | null) {
    setBusy(true);
    try {
      const res = await post<{ user: Me }>('/auth/avatar', { image });
      setUser(res.user);
      toast(image ? 'Profile photo updated.' : 'Profile photo removed.');
    } catch (err) {
      toast(errorMessage(err));
    } finally {
      setBusy(false);
    }
  }

  async function onFile(e: ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    try {
      await save(await shrinkPhoto(file));
    } catch (err) {
      toast(errorMessage(err));
    }
  }

  const fileInput = <input ref={input} type="file" accept="image/*" hidden onChange={(e) => void onFile(e)} />;
  return { user, busy, fileInput, choose: () => input.current?.click(), remove: () => void save(null) };
}

/** The sheet that opens from the avatar in the header of a resident's home page: their photo and their details. */
export function ProfilePhotoSheet({ onClose }: { onClose: () => void }) {
  const { user, busy, fileInput, choose, remove } = useProfilePhoto();
  return (
    <div className="photo-sheet" role="dialog" aria-modal="true" aria-label="Profile photo" onClick={onClose}>
      <div className="photo-sheet-inner" onClick={(e) => e.stopPropagation()}>
        <button type="button" className="icon-btn photo-sheet-close" onClick={onClose} aria-label="Close">
          <X size={22} />
        </button>
        <button type="button" className="photo-big" onClick={choose} disabled={busy} aria-label="Choose a profile photo">
          <Avatar name={user.name} src={user.avatar} className="avatar photo-big-img" />
          <span className="photo-badge">{busy ? <LoaderCircle size={18} className="spin" /> : <Camera size={18} />}</span>
        </button>
        <h2>{user.name}</h2>
        <p>{user.username}</p>
        <button type="button" className="btn btn-primary" onClick={choose} disabled={busy}>
          <ImagePlus size={20} /> {user.avatar ? 'Change photo' : 'Add a photo'}
        </button>
        {canEditDetails(user) && (
          <Link to="/details" className="btn btn-outline" onClick={onClose}>
            <UserRoundPen size={20} /> Edit details
          </Link>
        )}
        {user.avatar && (
          <button type="button" className="btn btn-quiet photo-remove" onClick={remove} disabled={busy}>
            <Trash2 size={18} /> Remove photo
          </button>
        )}
        {fileInput}
      </div>
    </div>
  );
}
