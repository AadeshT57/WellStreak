import { ImagePlus, Loader2 } from 'lucide-react';
import { useRef, useState } from 'react';
import { toast } from 'sonner';
import { apiError } from '@/lib/api';
import { UploadError, uploadFile } from '@/lib/upload';
import { cn } from '@/lib/utils';

/**
 * Click-to-upload tile. Shows the current image, handles validation, progress and the
 * "uploads not configured" (503) case explicitly instead of failing silently.
 */
export function ImageUpload({ purpose, gymId, target, label, currentUrl, onUploaded, shape = 'square', className, accept = 'image/jpeg,image/png,image/webp', children }) {
  const inputRef = useRef(null);
  const [progress, setProgress] = useState(null);

  const onChange = async (e) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setProgress(0);
    try {
      const result = await uploadFile(file, { purpose, gymId, target, label, onProgress: setProgress });
      toast.success('Upload saved');
      onUploaded?.(result);
    } catch (err) {
      if (err instanceof UploadError) toast.error(err.message);
      else {
        const { message, status } = apiError(err);
        toast.error(status === 503 ? 'Image uploads are not configured on this server yet.' : message);
      }
    } finally {
      setProgress(null);
    }
  };

  const busy = progress !== null;
  return (
    <>
      <input ref={inputRef} type="file" accept={accept} className="hidden" onChange={onChange} aria-label={children ? undefined : 'Upload image'} />
      {children ? (
        children({ open: () => inputRef.current?.click(), busy, progress })
      ) : (
        <button
          type="button"
          onClick={() => inputRef.current?.click()}
          disabled={busy}
          className={cn(
            'group relative flex cursor-pointer items-center justify-center overflow-hidden border border-dashed border-border bg-background text-muted-foreground transition-colors hover:border-primary hover:text-primary',
            shape === 'circle' ? 'size-24 rounded-full' : shape === 'wide' ? 'h-36 w-full rounded-lg' : 'size-24 rounded-lg',
            className,
          )}
          aria-label="Upload image"
        >
          {currentUrl && <img src={currentUrl} alt="" className="absolute inset-0 size-full object-cover" />}
          <span className={cn('relative flex flex-col items-center gap-1 text-xs', currentUrl && 'rounded-md bg-black/60 px-2 py-1 text-white opacity-0 group-hover:opacity-100')}>
            {busy ? <Loader2 className="size-5 animate-spin" /> : <ImagePlus className="size-5" />}
            {busy ? `${progress}%` : currentUrl ? 'Change' : 'Upload'}
          </span>
        </button>
      )}
    </>
  );
}
