// A passport photo with Change / Remove buttons. Used on My Profile, a student's record and
// My Daughters / My Details. The page decides where the photo is saved (onUpload / onRemove).
import { useRef, useState } from "react";
import { initialsOf, PHOTO_TYPES, profilePhotoUrl } from "./profileOptions";

type PhotoEditorProps = {
  photo?: string;
  name: string;
  canEdit: boolean;
  onUpload: (file: File) => Promise<void>;
  onRemove: () => Promise<void>;
};

const PhotoEditor = ({ photo, name, canEdit, onUpload, onRemove }: PhotoEditorProps) => {
  const input = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  const run = async (action: () => Promise<void>) => {
    setBusy(true);
    setError("");
    try {
      await action();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not save the photo.");
    } finally {
      setBusy(false);
    }
  };

  const chooseFile = (file: File | undefined) => {
    if (input.current) input.current.value = ""; // so the same file can be chosen again
    if (file) void run(() => onUpload(file));
  };

  const remove = () => {
    if (window.confirm(`Remove the photo of ${name}?`)) void run(onRemove);
  };

  return (
    <div className="photo-editor">
      {photo ? (
        <img className="photo-editor__photo" src={profilePhotoUrl(photo)} alt={`Passport photo of ${name}`} />
      ) : (
        <span className="photo-editor__photo photo-editor__photo--empty" aria-hidden="true">
          {initialsOf(name)}
        </span>
      )}
      {canEdit && (
        <div className="photo-editor__actions">
          <input
            ref={input}
            type="file"
            accept={PHOTO_TYPES}
            hidden
            onChange={(e) => chooseFile(e.target.files?.[0])}
          />
          <button type="button" className="portal-button portal-button--light" disabled={busy} onClick={() => input.current?.click()}>
            {busy ? "Saving…" : photo ? "Change photo" : "Add photo"}
          </button>
          {photo && (
            <button type="button" className="link-button" disabled={busy} onClick={remove}>
              Remove
            </button>
          )}
        </div>
      )}
      {error && <p className="portal-error" role="alert">{error}</p>}
    </div>
  );
};

export default PhotoEditor;
