import { Check, Copy } from 'lucide-react';
import { useEffect, useState } from 'react';
import { toast } from 'sonner';
import { cn } from '@/lib/utils';

/** Clipboard API is unavailable on insecure origins and in some embedded browsers. */
function copyWithSelection(text) {
  const el = document.createElement('textarea');
  el.value = text;
  el.setAttribute('readonly', '');
  el.style.position = 'fixed';
  el.style.opacity = '0';
  document.body.appendChild(el);
  el.select();
  try {
    return document.execCommand('copy');
  } catch {
    return false;
  } finally {
    el.remove();
  }
}

/** Shows an email address that copies to the clipboard on click instead of opening a mail app. */
export function CopyEmail({ email, className }) {
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    if (!copied) return undefined;
    const t = setTimeout(() => setCopied(false), 2000);
    return () => clearTimeout(t);
  }, [copied]);

  const copy = async () => {
    try {
      try {
        await navigator.clipboard.writeText(email);
      } catch {
        if (!copyWithSelection(email)) throw new Error('copy failed');
      }
      setCopied(true);
      toast.success('Email address copied');
    } catch {
      toast.error('Could not copy. Select the address and copy it manually.');
    }
  };

  return (
    <button
      type="button"
      onClick={copy}
      title="Copy email address"
      className={cn('group inline-flex max-w-full min-w-0 cursor-pointer items-center gap-1.5 text-left font-medium text-primary', className)}
    >
      <span className="min-w-0 select-all [overflow-wrap:anywhere]">{email}</span>
      {copied ? <Check className="size-3.5 shrink-0" aria-hidden /> : <Copy className="size-3.5 shrink-0 opacity-60 group-hover:opacity-100" aria-hidden />}
      <span className="sr-only">{copied ? 'Copied' : 'Copy email address'}</span>
    </button>
  );
}
