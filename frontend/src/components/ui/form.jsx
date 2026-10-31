import { useId } from 'react';
import { toast } from 'sonner';
import { apiError } from '@/lib/api';
import { cn } from '@/lib/utils';
import { Label } from './primitives';

/**
 * Label + control + error/hint. `children` is a render function receiving `{ id, aria-* }` props
 * so the control can be wired for accessibility.
 */
export function Field({ label, error, hint, className, required, children }) {
  const id = useId();
  const invalid = Boolean(error);
  return (
    <div className={cn('space-y-1.5', className)}>
      {label && (
        <Label htmlFor={id}>
          {label}
          {required && <span className="ml-0.5 text-primary">*</span>}
        </Label>
      )}
      {children({ id, 'aria-invalid': invalid, 'aria-describedby': invalid ? `${id}-error` : hint ? `${id}-hint` : undefined })}
      {invalid ? (
        <p id={`${id}-error`} className="text-xs text-danger">
          {error.message || String(error)}
        </p>
      ) : hint ? (
        <p id={`${id}-hint`} className="text-xs text-muted-foreground">
          {hint}
        </p>
      ) : null}
    </div>
  );
}

/** Maps API field errors onto react-hook-form fields and toasts the general message. */
export function handleFormError(err, setError) {
  const { message, errors } = apiError(err);
  let mapped = false;
  if (setError) {
    for (const e of errors || []) {
      if (e.field) {
        setError(e.field, { type: 'server', message: e.message });
        mapped = true;
      }
    }
  }
  toast.error(mapped ? 'Please fix the highlighted fields' : message);
}

/** Converts "" and NaN from inputs to undefined for optional numeric fields in zod schemas. */
export const emptyToUndefined = (v) => (v === '' || v === null || (typeof v === 'number' && Number.isNaN(v)) ? undefined : v);
