import { useRef, useState } from "react";
import photos from "@/data/photos.json";

/** Photos are matched by spring id. To add one, put the file in public/photos and list it in data/photos.json. */
export function SpringPhotos({ springId, name }: { springId: string; name: string }) {
  const files = (photos as Record<string, string[]>)[springId] ?? [];
  const [index, setIndex] = useState(0);
  const dialog = useRef<HTMLDialogElement>(null);
  if (!files.length) return null;
  const url = (file: string) => `${import.meta.env.BASE_URL}photos/${file}`;
  return (
    <div className="spring-photos">
      <button className="spring-photo" onClick={() => dialog.current?.showModal()} aria-label={`Enlarge photo of ${name}`}><img src={url(files[index])} alt={`Photo of ${name}`} /></button>
      {files.length > 1 && <div className="spring-thumbs">{files.map((f, i) => <button key={f} aria-label={`Photo ${i + 1} of ${files.length}`} aria-pressed={i === index} onClick={() => setIndex(i)}><img src={url(f)} alt="" /></button>)}</div>}
      <dialog ref={dialog} className="photo-dialog" onClick={(e) => e.target === e.currentTarget && dialog.current?.close()}>
        <img src={url(files[index])} alt={`Photo of ${name}`} />
        <div><strong>{name}</strong><button className="btn" onClick={() => dialog.current?.close()}>Close</button></div>
      </dialog>
    </div>
  );
}
