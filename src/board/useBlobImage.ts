import { useEffect, useState } from "react";
import { imageUrl } from "../model/images";

/** The board image with this id as an HTMLImageElement, once it has loaded. */
export function useBlobImage(id: string | null | undefined): HTMLImageElement | null {
  const [img, setImg] = useState<{ id: string; el: HTMLImageElement } | null>(null);
  useEffect(() => {
    if (!id) return;
    let live = true;
    void imageUrl(id).then((url) => {
      if (!url || !live) return;
      const el = new window.Image();
      el.onload = () => live && setImg({ id, el });
      el.src = url;
    });
    return () => {
      live = false;
    };
  }, [id]);
  return img && img.id === id ? img.el : null;
}
